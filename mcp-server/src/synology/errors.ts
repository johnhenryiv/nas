/**
 * DSM error codes shared across every Web API (per Synology's Web API guide).
 * These apply regardless of which SYNO.* API/method was called.
 */
const COMMON_ERROR_CODES: Record<number, string> = {
  100: 'Unknown error',
  101: 'No parameter of API, method or version',
  102: 'The requested API does not exist (the package providing it may not be installed)',
  103: 'The requested method does not exist',
  104: 'The requested version does not support this method',
  105: 'The logged in session does not have permission',
  106: 'Session timeout',
  107: 'Session interrupted by duplicate login',
  114: 'Missing required parameters',
  117: 'Data format is invalid',
  119: 'Invalid session, session not found or expired',
  120: 'Invalid parameters',
};

/** Session-expiry codes: safe to clear the cached sid and retry once after relogin. */
export const SESSION_EXPIRED_CODES = new Set([106, 107, 119]);

/** Codes specific to SYNO.API.Auth.login. */
const AUTH_ERROR_CODES: Record<number, string> = {
  400: 'Account or password is incorrect',
  401: 'Account is disabled',
  402: 'Permission denied for this account',
  403: '2-factor authentication code required',
  404: '2-factor authentication code is incorrect',
  406: 'This account must enable 2-factor authentication',
  407: 'Too many failed login attempts - the source IP may be temporarily blocked',
};

export class SynologyApiError extends Error {
  constructor(
    public readonly api: string,
    public readonly method: string,
    public readonly code: number,
    dsmMessage?: string,
  ) {
    super(
      `DSM error ${code} calling ${api}.${method}${dsmMessage ? `: ${dsmMessage}` : ''}`,
    );
    this.name = 'SynologyApiError';
  }
}

/** Human-readable hint for a DSM error code, or undefined if the code is unmapped. */
export function describeDsmError(api: string, code: number): string | undefined {
  if (api === 'SYNO.API.Auth' && code in AUTH_ERROR_CODES) {
    return AUTH_ERROR_CODES[code];
  }
  if (code in COMMON_ERROR_CODES) {
    return COMMON_ERROR_CODES[code];
  }
  return undefined;
}

export function mapDsmError(api: string, method: string, code: number): SynologyApiError {
  return new SynologyApiError(api, method, code, describeDsmError(api, code));
}

/** True if this DSM auth error code indicates the account requires 2FA (OTP). */
export function isOtpRequiredCode(code: number): boolean {
  return code === 403 || code === 404 || code === 406;
}
