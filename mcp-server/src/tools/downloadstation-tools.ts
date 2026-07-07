import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SynologyClient } from '../synology/client.js';
import * as downloadStation from '../synology/downloadstation.js';
import { handle } from './helpers.js';

export function registerDownloadStationTools(server: McpServer, client: SynologyClient) {
  server.registerTool(
    'dl_list_tasks',
    {
      description: 'List Download Station tasks and their transfer status.',
      inputSchema: {},
    },
    () => handle(() => downloadStation.listTasks(client)),
  );

  server.registerTool(
    'dl_get_task_info',
    {
      description: 'Get detailed info for one or more Download Station tasks by ID.',
      inputSchema: {
        ids: z.array(z.string()).min(1),
      },
    },
    (args) => handle(() => downloadStation.getTaskInfo(client, args.ids)),
  );

  server.registerTool(
    'dl_create_task',
    {
      description:
        'Create a new Download Station task from a URL/magnet link, or from an uploaded .torrent/.nzb file (base64).',
      inputSchema: {
        uri: z.string().optional().describe('HTTP(S), FTP, or magnet URI'),
        destination: z.string().optional().describe('Destination shared folder, relative to a volume'),
        filename: z.string().optional().describe('Filename for an uploaded .torrent/.nzb (used with contentBase64)'),
        contentBase64: z.string().optional().describe('Base64-encoded .torrent/.nzb file content'),
      },
    },
    (args) => handle(() => downloadStation.createTask(client, args)),
  );

  server.registerTool(
    'dl_control_task',
    {
      description: 'Pause, resume, or delete one or more Download Station tasks by ID.',
      inputSchema: {
        ids: z.array(z.string()).min(1),
        action: z.enum(['pause', 'resume', 'delete']),
      },
    },
    (args) => handle(() => downloadStation.controlTask(client, args)),
  );
}
