import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SynologyClient } from '../synology/client.js';
import * as notification from '../synology/notification.js';
import { handle } from './helpers.js';

export function registerNotificationTools(server: McpServer, client: SynologyClient) {
  server.registerTool(
    'notify_get_email_config',
    {
      description: "Get DSM's outbound email notification settings (SMTP server, recipient, enabled state).",
      inputSchema: {},
    },
    () => handle(() => notification.getEmailConfig(client)),
  );

  server.registerTool(
    'notify_set_email_config',
    {
      description: "Update DSM's outbound email notification settings.",
      inputSchema: {
        enabled: z.boolean().optional(),
        smtpServer: z.string().optional(),
        smtpPort: z.number().int().positive().optional(),
        fromAddr: z.string().optional(),
        toAddr: z.string().optional(),
        username: z.string().optional(),
        password: z.string().optional().describe('SMTP account password; never echoed back'),
        enableSsl: z.boolean().optional(),
      },
    },
    (args) => handle(() => notification.setEmailConfig(client, args)),
  );

  server.registerTool(
    'notify_send_test_email',
    {
      description: "Send a test email using DSM's currently configured SMTP notification settings.",
      inputSchema: {},
    },
    () => handle(() => notification.sendTestEmail(client)),
  );

  server.registerTool(
    'notify_get_status',
    {
      description: 'Report whether DSM email notifications are enabled and which SMTP server/recipient are configured.',
      inputSchema: {},
    },
    () => handle(() => notification.getStatus(client)),
  );
}
