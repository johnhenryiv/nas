import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SynologyClient } from '../synology/client.js';
import * as system from '../synology/system.js';
import { handle } from './helpers.js';

export const sysManagePackagesShape = {
  packageId: z.string().optional().describe('Package ID, required when action is provided'),
  action: z.enum(['start', 'stop']).optional().describe('Omit to list all packages instead'),
};

export function registerSystemTools(server: McpServer, client: SynologyClient) {
  server.registerTool(
    'sys_get_info',
    {
      description: 'Get basic DSM system information (model, DSM version, uptime, temperature).',
      inputSchema: {},
    },
    () => handle(() => system.getSystemInfo(client)),
  );

  server.registerTool(
    'sys_get_utilization',
    {
      description: 'Get current CPU, memory, and network utilization for the NAS.',
      inputSchema: {},
    },
    () => handle(() => system.getUtilization(client)),
  );

  server.registerTool(
    'sys_get_storage',
    {
      description: 'Get storage pool/volume/disk health and capacity information.',
      inputSchema: {},
    },
    () => handle(() => system.getStorage(client)),
  );

  server.registerTool(
    'sys_manage_packages',
    {
      description:
        'List installed DSM packages and their status, or start/stop a specific package by ID.',
      inputSchema: sysManagePackagesShape,
    },
    (args) => handle(() => system.managePackages(client, args)),
  );
}
