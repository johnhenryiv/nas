import type { SynologyClient } from './client.js';

const API_SYSTEM = 'SYNO.Core.System';
const API_UTILIZATION = 'SYNO.Core.System.Utilization';
const API_STORAGE = 'SYNO.Storage.CGI.Storage';
const API_PACKAGE = 'SYNO.Core.Package';
const API_PACKAGE_CONTROL = 'SYNO.Core.Package.Control';

export async function getSystemInfo(client: SynologyClient) {
  return client.call(API_SYSTEM, 'info', {});
}

export async function getUtilization(client: SynologyClient) {
  return client.call(API_UTILIZATION, 'get', {});
}

export async function getStorage(client: SynologyClient) {
  return client.call(API_STORAGE, 'load_info', {});
}

export async function managePackages(
  client: SynologyClient,
  params: { packageId?: string; action?: 'start' | 'stop' },
) {
  if (!params.action) {
    return client.call(API_PACKAGE, 'list', { additional: ['status'] });
  }
  if (!params.packageId) {
    throw new Error('packageId is required when action is provided');
  }
  return client.call(API_PACKAGE_CONTROL, params.action, { id: params.packageId });
}
