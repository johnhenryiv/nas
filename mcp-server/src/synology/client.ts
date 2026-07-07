import { Agent } from 'undici';
import type { Config } from '../config.js';
import { SESSION_EXPIRED_CODES, isOtpRequiredCode, describeDsmError, mapDsmError, SynologyApiError } from './errors.js';

interface ApiInfoEntry {
  path: string;
  minVersion: number;
  maxVersion: number;
}

/**
 * Fallback paths used only when SYNO.API.Info discovery itself fails (e.g. the
 * NAS is unreachable during discovery, or a very old DSM omits an entry). DSM
 * versions do shift some of these across releases - the discovery path above
 * is authoritative whenever it succeeds; this table exists purely as a
 * best-effort degradation, not as a source of truth.
 */
const DEFAULT_API_PATHS: Record<string, string> = {
  'SYNO.API.Auth': 'auth.cgi',
  'SYNO.API.Info': 'query.cgi',
  'SYNO.FileStation.List': 'entry.cgi',
  'SYNO.FileStation.CreateFolder': 'entry.cgi',
  'SYNO.FileStation.Rename': 'entry.cgi',
  'SYNO.FileStation.CopyMove': 'entry.cgi',
  'SYNO.FileStation.Delete': 'entry.cgi',
  'SYNO.FileStation.Upload': 'entry.cgi',
  'SYNO.FileStation.Download': 'entry.cgi',
  'SYNO.Core.System': 'entry.cgi',
  'SYNO.Core.System.Utilization': 'entry.cgi',
  'SYNO.Storage.CGI.Storage': 'entry.cgi',
  'SYNO.Core.Package': 'entry.cgi',
  'SYNO.Core.Package.Control': 'entry.cgi',
  'SYNO.Docker.Container': 'entry.cgi',
  'SYNO.Docker.Image': 'entry.cgi',
  'SYNO.Core.Docker.Container': 'entry.cgi',
  'SYNO.Core.Docker.Image': 'entry.cgi',
  'SYNO.DownloadStation.Task': 'entry.cgi',
  'SYNO.Core.Notification.Mail.Conf': 'entry.cgi',
};

export interface CallOptions {
  /** Preferred API version; clamped to what SYNO.API.Info reports as supported. */
  version?: number;
  /** When set, the request is sent as a multipart/form-data POST carrying this file field. */
  formData?: FormData;
  /** Internal: set to false to prevent a second relogin-and-retry loop. */
  allowRetry?: boolean;
}

/**
 * Thin client over a Synology DSM's Web API (https://<host>:<port>/webapi/).
 * Handles session login/reuse, transparent relogin on session expiry, and
 * dynamic discovery of each API's CGI path + supported version via
 * SYNO.API.Info (falling back to DEFAULT_API_PATHS if discovery fails).
 */
export class SynologyClient {
  private sid: string | null = null;
  private loginPromise: Promise<string> | null = null;
  private readonly apiInfoCache = new Map<string, ApiInfoEntry | null>();
  private readonly dispatcher?: Agent;

  constructor(private readonly cfg: Config) {
    if (cfg.protocol === 'https' && !cfg.verifyTLS) {
      this.dispatcher = new Agent({ connect: { rejectUnauthorized: false } });
    }
  }

  private baseUrl(): string {
    return `${this.cfg.protocol}://${this.cfg.host}:${this.cfg.port}/webapi`;
  }

  private async rawRequest(
    path: string,
    params: Record<string, string>,
    body?: FormData,
  ): Promise<any> {
    const url = new URL(`${this.baseUrl()}/${path}`);
    if (!body) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.requestTimeoutMs);
    try {
      // `dispatcher` (used to opt out of TLS verification for self-signed NAS
      // certs) isn't part of the standard fetch typings, hence the cast.
      const response = await fetch(url, {
        method: body ? 'POST' : 'GET',
        body,
        dispatcher: this.dispatcher,
        signal: controller.signal,
      } as RequestInit);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText} requesting ${path}`);
      }
      return await response.json();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(
          `Could not reach the NAS at ${this.baseUrl()} - request to ${path} timed out after ${this.cfg.requestTimeoutMs}ms.`,
        );
      }
      if (err instanceof TypeError) {
        throw new Error(
          `Could not reach the NAS at ${this.baseUrl()} - check SYNOLOGY_HOST/PORT/PROTOCOL, network connectivity, and SYNOLOGY_VERIFY_TLS if using a self-signed certificate. (${err.message})`,
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchApiInfo(api: string): Promise<ApiInfoEntry | null> {
    try {
      const json = await this.rawRequest('query.cgi', {
        api: 'SYNO.API.Info',
        method: 'query',
        version: '1',
        query: api,
      });
      const entry = json?.data?.[api];
      if (!entry || typeof entry.path !== 'string') return null;
      return {
        path: entry.path,
        minVersion: entry.minVersion ?? 1,
        maxVersion: entry.maxVersion ?? entry.minVersion ?? 1,
      };
    } catch {
      return null;
    }
  }

  private async getApiInfo(api: string): Promise<ApiInfoEntry | null> {
    if (!this.apiInfoCache.has(api)) {
      this.apiInfoCache.set(api, await this.fetchApiInfo(api));
    }
    return this.apiInfoCache.get(api) ?? null;
  }

  private async resolveApi(api: string, preferredVersion?: number): Promise<{ path: string; version: number }> {
    const entry = await this.getApiInfo(api);
    if (entry) {
      const version = preferredVersion
        ? Math.min(Math.max(preferredVersion, entry.minVersion), entry.maxVersion)
        : entry.maxVersion;
      return { path: entry.path, version };
    }
    const fallbackPath = DEFAULT_API_PATHS[api];
    if (!fallbackPath) {
      throw new Error(`No known CGI path for DSM API "${api}" and SYNO.API.Info discovery failed.`);
    }
    return { path: fallbackPath, version: preferredVersion ?? 1 };
  }

  /**
   * Given several possible API namespaces for the same feature (e.g. DSM
   * versions disagree on whether Container Manager lives under
   * SYNO.Docker.* or SYNO.Core.Docker.*), returns the first one that
   * SYNO.API.Info actually reports as available on this NAS. Falls back to
   * the first candidate if none can be confirmed, so the call still attempts
   * the most likely namespace rather than failing outright.
   */
  async resolveApiName(candidates: string[]): Promise<string> {
    for (const name of candidates) {
      if (await this.getApiInfo(name)) return name;
    }
    return candidates[0];
  }

  private async ensureSession(): Promise<string> {
    if (this.sid) return this.sid;
    if (!this.loginPromise) {
      this.loginPromise = this.login().finally(() => {
        this.loginPromise = null;
      });
    }
    return this.loginPromise;
  }

  private async login(): Promise<string> {
    const params: Record<string, string> = {
      api: 'SYNO.API.Auth',
      method: 'login',
      version: '6',
      account: this.cfg.username,
      passwd: this.cfg.password,
      session: this.cfg.sessionName,
      format: 'sid',
    };
    if (this.cfg.otpCode) params.otp_code = this.cfg.otpCode;

    const json = await this.rawRequest('auth.cgi', params);
    if (!json.success) {
      const code: number = json.error?.code ?? 100;
      if (isOtpRequiredCode(code)) {
        throw new SynologyApiError(
          'SYNO.API.Auth',
          'login',
          code,
          `${describeDsmError('SYNO.API.Auth', code)}. This DSM account requires two-factor authentication. ` +
            'SYNOLOGY_OTP_CODE is a single-use, time-limited code and unsuitable for a long-running server - ' +
            'prefer a dedicated automation account with 2FA disabled, or an app-specific password if your DSM version supports one.',
        );
      }
      throw mapDsmError('SYNO.API.Auth', 'login', code);
    }
    this.sid = json.data.sid as string;
    return this.sid;
  }

  /** Best-effort session teardown; safe to call even if never logged in. */
  async logout(): Promise<void> {
    if (!this.sid) return;
    const sid = this.sid;
    this.sid = null;
    try {
      await this.rawRequest('auth.cgi', {
        api: 'SYNO.API.Auth',
        method: 'logout',
        version: '6',
        session: this.cfg.sessionName,
        _sid: sid,
      });
    } catch {
      // best-effort only - the process is shutting down regardless.
    }
  }

  /**
   * Invokes a DSM Web API method, transparently logging in on first use and
   * relogging in once if the session has expired mid-call.
   */
  async call<T = unknown>(
    api: string,
    method: string,
    params: Record<string, unknown> = {},
    opts: CallOptions = {},
  ): Promise<T> {
    const { path, version } = await this.resolveApi(api, opts.version);
    const sid = await this.ensureSession();

    const encodedParams: Record<string, string> = {};
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) continue;
      encodedParams[key] = typeof value === 'string' ? value : JSON.stringify(value);
    }

    let json: any;
    if (opts.formData) {
      const form = opts.formData;
      form.set('api', api);
      form.set('method', method);
      form.set('version', String(version));
      form.set('_sid', sid);
      for (const [key, value] of Object.entries(encodedParams)) {
        form.set(key, value);
      }
      json = await this.rawRequest(path, {}, form);
    } else {
      json = await this.rawRequest(path, {
        api,
        method,
        version: String(version),
        _sid: sid,
        ...encodedParams,
      });
    }

    if (json.success) {
      return json.data as T;
    }

    const code: number = json.error?.code ?? 100;
    if (SESSION_EXPIRED_CODES.has(code) && opts.allowRetry !== false) {
      this.sid = null;
      return this.call<T>(api, method, params, { ...opts, allowRetry: false });
    }
    throw mapDsmError(api, method, code);
  }

  /**
   * Like call(), but for endpoints (e.g. FileStation.Download) that return
   * the raw file body instead of a JSON envelope on success. DSM still
   * returns a JSON error envelope on failure, so the content-type is used to
   * distinguish the two cases.
   */
  async callBinary(
    api: string,
    method: string,
    params: Record<string, unknown> = {},
    opts: CallOptions = {},
  ): Promise<{ buffer: Buffer; contentType: string | null }> {
    const { path, version } = await this.resolveApi(api, opts.version);
    const sid = await this.ensureSession();

    const url = new URL(`${this.baseUrl()}/${path}`);
    url.searchParams.set('api', api);
    url.searchParams.set('method', method);
    url.searchParams.set('version', String(version));
    url.searchParams.set('_sid', sid);
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) continue;
      url.searchParams.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.requestTimeoutMs);
    try {
      const response = await fetch(url, {
        dispatcher: this.dispatcher,
        signal: controller.signal,
      } as RequestInit);
      const contentType = response.headers.get('content-type');

      if (contentType?.includes('application/json')) {
        const json = (await response.json()) as { error?: { code?: number } };
        const code: number = json.error?.code ?? 100;
        if (SESSION_EXPIRED_CODES.has(code) && opts.allowRetry !== false) {
          this.sid = null;
          return this.callBinary(api, method, params, { ...opts, allowRetry: false });
        }
        throw mapDsmError(api, method, code);
      }
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText} requesting ${path}`);
      }
      const arrayBuffer = await response.arrayBuffer();
      return { buffer: Buffer.from(arrayBuffer), contentType };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(
          `Could not reach the NAS at ${this.baseUrl()} - request to ${path} timed out after ${this.cfg.requestTimeoutMs}ms.`,
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}
