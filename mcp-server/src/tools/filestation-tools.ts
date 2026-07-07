import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SynologyClient } from '../synology/client.js';
import * as fileStation from '../synology/filestation.js';
import { handle } from './helpers.js';

export const fsListFolderShape = {
  folderPath: z.string().describe('Absolute File Station path, e.g. "/volume1/homes/user"'),
  offset: z.number().int().nonnegative().optional(),
  limit: z.number().int().positive().max(1000).optional(),
  sortBy: z.string().optional(),
  sortDirection: z.enum(['asc', 'desc']).optional(),
  pattern: z.string().optional().describe('Optional filename filter pattern'),
  filetype: z.enum(['file', 'dir', 'all']).optional(),
};

export const fsCreateFolderShape = {
  folderPath: z.string().describe('Parent folder path, e.g. "/volume1/homes/user"'),
  name: z.string().describe('New folder name'),
  forceParent: z.boolean().optional().describe('Create intermediate parent folders if missing'),
};

export function registerFileStationTools(
  server: McpServer,
  client: SynologyClient,
  maxInlineDownloadBytes: number,
) {
  server.registerTool(
    'fs_list_shares',
    {
      description: 'List the top-level shared folders exposed by File Station on the NAS.',
      inputSchema: {},
    },
    () => handle(() => fileStation.listShares(client)),
  );

  server.registerTool(
    'fs_list_folder',
    {
      description: 'List the contents of a folder on the NAS via File Station.',
      inputSchema: fsListFolderShape,
    },
    (args) => handle(() => fileStation.listFolder(client, args)),
  );

  server.registerTool(
    'fs_get_info',
    {
      description: 'Get metadata (size, modified time, permissions) for one or more File Station paths.',
      inputSchema: {
        paths: z.array(z.string()).min(1),
      },
    },
    (args) => handle(() => fileStation.getInfo(client, args.paths)),
  );

  server.registerTool(
    'fs_create_folder',
    {
      description: 'Create a new folder via File Station.',
      inputSchema: fsCreateFolderShape,
    },
    (args) => handle(() => fileStation.createFolder(client, args)),
  );

  server.registerTool(
    'fs_move_or_rename',
    {
      description:
        'Rename a file/folder in place, or move it to a different folder via File Station.',
      inputSchema: {
        path: z.string().describe('Current absolute path of the file or folder'),
        newName: z.string().optional().describe('New name (required for a same-folder rename)'),
        destFolderPath: z.string().optional().describe('Destination folder path for a cross-folder move'),
      },
    },
    (args) => handle(() => fileStation.moveOrRename(client, args)),
  );

  server.registerTool(
    'fs_delete',
    {
      description: 'Delete one or more files/folders via File Station.',
      inputSchema: {
        paths: z.array(z.string()).min(1),
        recursive: z.boolean().optional().describe('Delete folder contents recursively (default true)'),
      },
    },
    (args) => handle(() => fileStation.deleteEntries(client, args)),
  );

  server.registerTool(
    'fs_upload_file',
    {
      description: 'Upload a small file to a File Station folder. Content is provided as base64.',
      inputSchema: {
        destFolderPath: z.string(),
        filename: z.string(),
        contentBase64: z.string().describe('Base64-encoded file content'),
        overwrite: z.boolean().optional(),
        createParents: z.boolean().optional(),
      },
    },
    (args) => handle(() => fileStation.uploadFile(client, args)),
  );

  server.registerTool(
    'fs_download_file',
    {
      description:
        `Download a file from File Station. Returns the content base64-encoded inline if it is at most ${maxInlineDownloadBytes} bytes ` +
        '(SYNOLOGY_MAX_INLINE_DOWNLOAD_BYTES); larger files are rejected with their actual size reported.',
      inputSchema: {
        path: z.string().describe('Absolute File Station path of the file to download'),
      },
    },
    (args) =>
      handle(async () => {
        const { buffer, contentType } = await fileStation.downloadFile(client, args.path);
        if (buffer.byteLength > maxInlineDownloadBytes) {
          throw new Error(
            `File is ${buffer.byteLength} bytes, which exceeds the inline limit of ${maxInlineDownloadBytes} bytes (SYNOLOGY_MAX_INLINE_DOWNLOAD_BYTES).`,
          );
        }
        return {
          path: args.path,
          contentType,
          sizeBytes: buffer.byteLength,
          contentBase64: buffer.toString('base64'),
        };
      }),
  );
}
