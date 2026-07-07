import type { SynologyClient } from './client.js';

/**
 * DSM 7.2+ renamed the "Docker" app to "Container Manager" in the UI. Some
 * builds report the underlying API under SYNO.Docker.*, others under
 * SYNO.Core.Docker.* - resolveApiName() picks whichever SYNO.API.Info
 * actually confirms on the target NAS instead of hardcoding one.
 */
const CONTAINER_API_CANDIDATES = ['SYNO.Docker.Container', 'SYNO.Core.Docker.Container'];
const IMAGE_API_CANDIDATES = ['SYNO.Docker.Image', 'SYNO.Core.Docker.Image'];

export async function listContainers(
  client: SynologyClient,
  params: { name?: string; additional?: string[] } = {},
) {
  const api = await client.resolveApiName(CONTAINER_API_CANDIDATES);
  if (params.name) {
    return client.call(api, 'get', { name: params.name, additional: params.additional ?? ['status', 'detail'] });
  }
  return client.call(api, 'list', { additional: params.additional ?? ['status'] });
}

export async function containerAction(
  client: SynologyClient,
  params: { name: string; action: 'start' | 'stop' | 'restart' },
) {
  const api = await client.resolveApiName(CONTAINER_API_CANDIDATES);
  return client.call(api, params.action, { name: params.name });
}

export async function listImages(client: SynologyClient) {
  const api = await client.resolveApiName(IMAGE_API_CANDIDATES);
  return client.call(api, 'list', {});
}
