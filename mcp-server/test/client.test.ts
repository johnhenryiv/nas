import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SynologyClient } from '../src/synology/client.js';
import type { Config } from '../src/config.js';

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    headers: { get: () => 'application/json' },
    json: async () => body,
    arrayBuffer: async () => new ArrayBuffer(0),
  };
}

const baseConfig: Config = {
  host: '127.0.0.1',
  port: 5001,
  protocol: 'https',
  username: 'user',
  password: 'pass',
  verifyTLS: true,
  sessionName: 'test-session',
  requestTimeoutMs: 5000,
  maxInlineDownloadBytes: 5_000_000,
  logLevel: 'info',
};

const DISCOVERY_OK = () =>
  jsonResponse({
    success: true,
    data: { 'SYNO.Test.Api': { path: 'entry.cgi', minVersion: 1, maxVersion: 3 } },
  });
const LOGIN_OK = (sid: string) => jsonResponse({ success: true, data: { sid } });

describe('SynologyClient.call', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('discovers the API path once and reuses the session across multiple calls', async () => {
    const client = new SynologyClient(baseConfig);
    fetchMock
      .mockResolvedValueOnce(DISCOVERY_OK())
      .mockResolvedValueOnce(LOGIN_OK('sid-1'))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { hello: 'world' } }))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { again: true } }));

    const first = await client.call('SYNO.Test.Api', 'method1', {});
    const second = await client.call('SYNO.Test.Api', 'method2', {});

    expect(first).toEqual({ hello: 'world' });
    expect(second).toEqual({ again: true });
    expect(fetchMock).toHaveBeenCalledTimes(4);

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.filter((u) => u.includes('SYNO.API.Info'))).toHaveLength(1);
    expect(urls.filter((u) => u.includes('method=login'))).toHaveLength(1);
  });

  it('transparently relogs in once and retries after a session-expired error', async () => {
    const client = new SynologyClient(baseConfig);
    fetchMock
      .mockResolvedValueOnce(DISCOVERY_OK())
      .mockResolvedValueOnce(LOGIN_OK('sid-1'))
      .mockResolvedValueOnce(jsonResponse({ success: false, error: { code: 106 } }))
      .mockResolvedValueOnce(LOGIN_OK('sid-2'))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { ok: true } }));

    const result = await client.call('SYNO.Test.Api', 'method1', {});

    expect(result).toEqual({ ok: true });
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.filter((u) => u.includes('method=login'))).toHaveLength(2);
  });

  it('throws a SynologyApiError if the retry also fails, without looping forever', async () => {
    const client = new SynologyClient(baseConfig);
    fetchMock
      .mockResolvedValueOnce(DISCOVERY_OK())
      .mockResolvedValueOnce(LOGIN_OK('sid-1'))
      .mockResolvedValueOnce(jsonResponse({ success: false, error: { code: 106 } }))
      .mockResolvedValueOnce(LOGIN_OK('sid-2'))
      .mockResolvedValueOnce(jsonResponse({ success: false, error: { code: 105 } }));

    await expect(client.call('SYNO.Test.Api', 'method1', {})).rejects.toThrow(/DSM error 105/);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('falls back to the default path table when SYNO.API.Info discovery fails', async () => {
    const client = new SynologyClient(baseConfig);
    fetchMock
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(LOGIN_OK('sid-1'))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { ok: true } }));

    const result = await client.call('SYNO.Core.System', 'info', {});
    expect(result).toEqual({ ok: true });

    const finalUrl = String(fetchMock.mock.calls.at(-1)?.[0]);
    expect(finalUrl).toContain('entry.cgi');
  });
});

describe('SynologyClient TLS configuration', () => {
  it('only builds a TLS-verification-bypassing dispatcher when verifyTLS is false', () => {
    const verifying = new SynologyClient(baseConfig) as unknown as { dispatcher?: unknown };
    const notVerifying = new SynologyClient({ ...baseConfig, verifyTLS: false }) as unknown as {
      dispatcher?: unknown;
    };

    expect(verifying.dispatcher).toBeUndefined();
    expect(notVerifying.dispatcher).toBeDefined();
  });

  it('never builds a dispatcher for plain http, even with verifyTLS false', () => {
    const client = new SynologyClient({ ...baseConfig, protocol: 'http', verifyTLS: false }) as unknown as {
      dispatcher?: unknown;
    };
    expect(client.dispatcher).toBeUndefined();
  });
});
