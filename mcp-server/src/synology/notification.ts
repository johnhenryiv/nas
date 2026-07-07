import type { SynologyClient } from './client.js';

const API_MAIL_CONF = 'SYNO.Core.Notification.Mail.Conf';

/**
 * Field names below (enable_mail, smtp_server, passwd, ...) follow DSM's
 * general Core.Notification conventions but aren't published in Synology's
 * public Web API guide - verify against SYNO.API.Info / a browser network
 * trace of DSM's own "Email" notification settings page on the target NAS.
 */
function redactPassword<T extends Record<string, unknown> | undefined>(data: T): T {
  if (data && typeof data === 'object' && 'passwd' in data) {
    return { ...data, passwd: '[redacted]' };
  }
  return data;
}

export async function getEmailConfig(client: SynologyClient) {
  const data = await client.call<Record<string, unknown>>(API_MAIL_CONF, 'get', {});
  return redactPassword(data);
}

export async function setEmailConfig(
  client: SynologyClient,
  params: {
    enabled?: boolean;
    smtpServer?: string;
    smtpPort?: number;
    fromAddr?: string;
    toAddr?: string;
    username?: string;
    password?: string;
    enableSsl?: boolean;
  },
) {
  const data = await client.call<Record<string, unknown>>(API_MAIL_CONF, 'set', {
    enable_mail: params.enabled,
    smtp_server: params.smtpServer,
    smtp_port: params.smtpPort,
    from_addr: params.fromAddr,
    to_addr: params.toAddr,
    username: params.username,
    passwd: params.password,
    enable_ssl: params.enableSsl,
  });
  return redactPassword(data);
}

/** Triggers DSM's "Send Test Mail" action using the currently configured SMTP settings. */
export async function sendTestEmail(client: SynologyClient) {
  return client.call(API_MAIL_CONF, 'test_setting', {});
}

export async function getStatus(client: SynologyClient) {
  const config = await getEmailConfig(client);
  return {
    emailEnabled: Boolean(config?.enable_mail),
    smtpServer: (config?.smtp_server as string | undefined) ?? null,
    toAddr: (config?.to_addr as string | undefined) ?? null,
  };
}
