import type { SynologyClient } from './client.js';

const API_LIST = 'SYNO.FileStation.List';
const API_CREATE_FOLDER = 'SYNO.FileStation.CreateFolder';
const API_RENAME = 'SYNO.FileStation.Rename';
const API_COPY_MOVE = 'SYNO.FileStation.CopyMove';
const API_DELETE = 'SYNO.FileStation.Delete';
const API_UPLOAD = 'SYNO.FileStation.Upload';
const API_DOWNLOAD = 'SYNO.FileStation.Download';

const DEFAULT_ADDITIONAL = ['size', 'time', 'perm', 'type'];

export async function listShares(client: SynologyClient, params: { additional?: string[] } = {}) {
  return client.call(API_LIST, 'list_share', { additional: params.additional ?? DEFAULT_ADDITIONAL });
}

export async function listFolder(
  client: SynologyClient,
  params: {
    folderPath: string;
    offset?: number;
    limit?: number;
    sortBy?: string;
    sortDirection?: 'asc' | 'desc';
    pattern?: string;
    filetype?: 'file' | 'dir' | 'all';
  },
) {
  return client.call(API_LIST, 'list', {
    folder_path: params.folderPath,
    offset: params.offset,
    limit: params.limit,
    sort_by: params.sortBy,
    sort_direction: params.sortDirection,
    pattern: params.pattern,
    filetype: params.filetype,
    additional: DEFAULT_ADDITIONAL,
  });
}

export async function getInfo(client: SynologyClient, paths: string[]) {
  return client.call(API_LIST, 'getinfo', { path: paths, additional: DEFAULT_ADDITIONAL });
}

export async function createFolder(
  client: SynologyClient,
  params: { folderPath: string; name: string; forceParent?: boolean },
) {
  return client.call(API_CREATE_FOLDER, 'create', {
    folder_path: params.folderPath,
    name: params.name,
    force_parent: params.forceParent,
  });
}

/** Polls a DSM async-task API (CopyMove/Delete) until it reports finished, or times out. */
async function pollAsyncTask<T>(
  client: SynologyClient,
  api: string,
  taskId: string,
  opts: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const intervalMs = opts.intervalMs ?? 500;
  const start = Date.now();
  for (;;) {
    const status = await client.call<{ finished?: boolean }>(api, 'status', { taskid: taskId });
    if (status.finished) return status as T;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Timed out waiting for ${api} task ${taskId} to finish after ${timeoutMs}ms`);
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

export async function moveOrRename(
  client: SynologyClient,
  params: { path: string; newName?: string; destFolderPath?: string },
) {
  if (params.destFolderPath === undefined) {
    if (!params.newName) {
      throw new Error('newName is required when destFolderPath is not provided');
    }
    return client.call(API_RENAME, 'rename', { path: params.path, name: params.newName });
  }
  const start = await client.call<{ taskid: string }>(API_COPY_MOVE, 'start', {
    path: [params.path],
    dest_folder_path: params.destFolderPath,
    remove_src: true,
    overwrite: false,
  });
  return pollAsyncTask(client, API_COPY_MOVE, start.taskid);
}

export async function deleteEntries(client: SynologyClient, params: { paths: string[]; recursive?: boolean }) {
  const start = await client.call<{ taskid: string }>(API_DELETE, 'start', {
    path: params.paths,
    recursive: params.recursive ?? true,
  });
  return pollAsyncTask(client, API_DELETE, start.taskid);
}

export async function uploadFile(
  client: SynologyClient,
  params: { destFolderPath: string; filename: string; contentBase64: string; overwrite?: boolean; createParents?: boolean },
) {
  const buffer = Buffer.from(params.contentBase64, 'base64');
  const form = new FormData();
  form.set('path', params.destFolderPath);
  form.set('create_parents', String(params.createParents ?? true));
  form.set('overwrite', String(params.overwrite ?? false));
  form.set('file', new Blob([buffer]), params.filename);
  return client.call(API_UPLOAD, 'upload', {}, { formData: form });
}

export async function downloadFile(client: SynologyClient, path: string) {
  return client.callBinary(API_DOWNLOAD, 'download', { path, mode: 'download' });
}
