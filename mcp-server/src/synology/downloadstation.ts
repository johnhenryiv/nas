import type { SynologyClient } from './client.js';

const API_TASK = 'SYNO.DownloadStation.Task';

export async function listTasks(client: SynologyClient, params: { additional?: string[] } = {}) {
  return client.call(API_TASK, 'list', { additional: params.additional ?? ['detail', 'transfer'] });
}

export async function getTaskInfo(client: SynologyClient, ids: string[]) {
  return client.call(API_TASK, 'getinfo', { id: ids, additional: ['detail', 'transfer'] });
}

export async function createTask(
  client: SynologyClient,
  params: { uri?: string; destination?: string; filename?: string; contentBase64?: string },
) {
  if (params.contentBase64 && params.filename) {
    const form = new FormData();
    if (params.destination) form.set('destination', params.destination);
    form.set('file', new Blob([Buffer.from(params.contentBase64, 'base64')]), params.filename);
    return client.call(API_TASK, 'create', {}, { formData: form });
  }
  if (!params.uri) {
    throw new Error('Either uri, or filename + contentBase64 (an uploaded .torrent/.nzb file), is required');
  }
  return client.call(API_TASK, 'create', { uri: params.uri, destination: params.destination });
}

export async function controlTask(
  client: SynologyClient,
  params: { ids: string[]; action: 'pause' | 'resume' | 'delete' },
) {
  return client.call(API_TASK, params.action, { id: params.ids });
}
