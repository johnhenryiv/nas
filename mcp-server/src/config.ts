import { z } from 'zod';

const boolFromString = z
  .enum(['true', 'false'])
  .transform((v) => v === 'true');

const envSchema = z.object({
  SYNOLOGY_HOST: z.string().min(1, 'SYNOLOGY_HOST is required'),
  SYNOLOGY_USERNAME: z.string().min(1, 'SYNOLOGY_USERNAME is required'),
  SYNOLOGY_PASSWORD: z.string().min(1, 'SYNOLOGY_PASSWORD is required'),
  SYNOLOGY_OTP_CODE: z.string().optional(),
  SYNOLOGY_PORT: z.coerce.number().int().positive().default(5001),
  SYNOLOGY_PROTOCOL: z.enum(['http', 'https']).default('https'),
  SYNOLOGY_VERIFY_TLS: boolFromString.default('true'),
  SYNOLOGY_SESSION_NAME: z.string().min(1).default('nas-mcp'),
  SYNOLOGY_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  SYNOLOGY_MAX_INLINE_DOWNLOAD_BYTES: z.coerce.number().int().positive().default(5_000_000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type Config = {
  host: string;
  port: number;
  protocol: 'http' | 'https';
  username: string;
  password: string;
  otpCode?: string;
  verifyTLS: boolean;
  sessionName: string;
  requestTimeoutMs: number;
  maxInlineDownloadBytes: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
};

/**
 * Parses and validates process.env, failing fast (stderr + exit) before any
 * DSM network call is attempted. Never logs SYNOLOGY_PASSWORD.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    console.error(`Invalid configuration:\n${issues}`);
    process.exit(1);
  }

  const parsed = result.data;
  return {
    host: parsed.SYNOLOGY_HOST,
    port: parsed.SYNOLOGY_PORT,
    protocol: parsed.SYNOLOGY_PROTOCOL,
    username: parsed.SYNOLOGY_USERNAME,
    password: parsed.SYNOLOGY_PASSWORD,
    otpCode: parsed.SYNOLOGY_OTP_CODE,
    verifyTLS: parsed.SYNOLOGY_VERIFY_TLS,
    sessionName: parsed.SYNOLOGY_SESSION_NAME,
    requestTimeoutMs: parsed.SYNOLOGY_REQUEST_TIMEOUT_MS,
    maxInlineDownloadBytes: parsed.SYNOLOGY_MAX_INLINE_DOWNLOAD_BYTES,
    logLevel: parsed.LOG_LEVEL,
  };
}
