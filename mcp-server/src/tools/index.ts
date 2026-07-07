import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SynologyClient } from '../synology/client.js';
import { registerFileStationTools } from './filestation-tools.js';
import { registerSystemTools } from './system-tools.js';
import { registerDockerTools } from './docker-tools.js';
import { registerDownloadStationTools } from './downloadstation-tools.js';
import { registerNotificationTools } from './notification-tools.js';

export function registerAllTools(server: McpServer, client: SynologyClient, maxInlineDownloadBytes: number) {
  registerFileStationTools(server, client, maxInlineDownloadBytes);
  registerSystemTools(server, client);
  registerDockerTools(server, client);
  registerDownloadStationTools(server, client);
  registerNotificationTools(server, client);
}
