import { describe, it, expect } from 'vitest';
import {
  describeDsmError,
  mapDsmError,
  isOtpRequiredCode,
  SynologyApiError,
  SESSION_EXPIRED_CODES,
} from '../src/synology/errors.js';

describe('describeDsmError', () => {
  it('maps common shared error codes regardless of API', () => {
    expect(describeDsmError('SYNO.FileStation.List', 105)).toMatch(/permission/i);
    expect(describeDsmError('SYNO.Docker.Container', 102)).toMatch(/does not exist/i);
  });

  it('maps SYNO.API.Auth-specific codes only for that API', () => {
    expect(describeDsmError('SYNO.API.Auth', 400)).toMatch(/account or password/i);
    expect(describeDsmError('SYNO.FileStation.List', 400)).toBeUndefined();
  });

  it('returns undefined for unmapped codes', () => {
    expect(describeDsmError('SYNO.FileStation.List', 999999)).toBeUndefined();
  });
});

describe('mapDsmError', () => {
  it('produces a SynologyApiError with a readable message', () => {
    const err = mapDsmError('SYNO.FileStation.List', 'list', 105);
    expect(err).toBeInstanceOf(SynologyApiError);
    expect(err.code).toBe(105);
    expect(err.api).toBe('SYNO.FileStation.List');
    expect(err.method).toBe('list');
    expect(err.message).toContain('105');
    expect(err.message).toContain('permission');
  });

  it('degrades gracefully for an unmapped code', () => {
    const err = mapDsmError('SYNO.Weird.Api', 'doit', 12345);
    expect(err.message).toBe('DSM error 12345 calling SYNO.Weird.Api.doit');
  });
});

describe('isOtpRequiredCode', () => {
  it('recognizes the 2FA-related auth codes', () => {
    expect(isOtpRequiredCode(403)).toBe(true);
    expect(isOtpRequiredCode(404)).toBe(true);
    expect(isOtpRequiredCode(406)).toBe(true);
  });

  it('rejects unrelated codes', () => {
    expect(isOtpRequiredCode(400)).toBe(false);
    expect(isOtpRequiredCode(105)).toBe(false);
  });
});

describe('SESSION_EXPIRED_CODES', () => {
  it('contains the known session-expiry codes', () => {
    expect(SESSION_EXPIRED_CODES.has(106)).toBe(true);
    expect(SESSION_EXPIRED_CODES.has(107)).toBe(true);
    expect(SESSION_EXPIRED_CODES.has(119)).toBe(true);
    expect(SESSION_EXPIRED_CODES.has(105)).toBe(false);
  });
});
