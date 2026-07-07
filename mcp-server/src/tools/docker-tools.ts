import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SynologyClient } from '../synology/client.js';
import * as docker from '../synology/docker.js';
import { handle } from './helpers.js';

export function registerDockerTools(server: McpServer, client: SynologyClient) {
  server.registerTool(
    'docker_list_containers',
    {
      description: 'List Docker/Container Manager containers, or get details for one by name.',
      inputSchema: {
        name: z.string().optional().describe('Container name; omit to list all containers'),
      },
    },
    (args) => handle(() => docker.listContainers(client, args)),
  );

  server.registerTool(
    'docker_container_action',
    {
      description: 'Start, stop, or restart a Docker/Container Manager container by name.',
      inputSchema: {
        name: z.string(),
        action: z.enum(['start', 'stop', 'restart']),
      },
    },
    (args) => handle(() => docker.containerAction(client, args)),
  );

  server.registerTool(
    'docker_list_images',
    {
      description: 'List Docker/Container Manager images available on the NAS.',
      inputSchema: {},
    },
    () => handle(() => docker.listImages(client)),
  );
}
