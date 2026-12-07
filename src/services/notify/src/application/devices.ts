import { parsePushEndpoint } from '../domain/push-endpoint.js';
import { NotifyError, type DeviceStore, type DeviceSummary, type NewDevice } from './ports.js';

export const MAX_DEVICES = 10;

export const listDevices = (devices: DeviceStore, userId: string): Promise<DeviceSummary[]> =>
  devices.list(userId);

export async function registerDevice(
  deps: { devices: DeviceStore; allowHosts: string[] },
  userId: string,
  device: NewDevice,
): Promise<string> {
  const url = parsePushEndpoint(device.endpoint, deps.allowHosts);
  if (!url) throw new NotifyError('notify.push_endpoint');
  url.hash = '';
  return deps.devices.upsert(userId, { ...device, endpoint: url.href }, MAX_DEVICES);
}

export async function removeDevice(
  devices: DeviceStore,
  userId: string,
  id: string,
): Promise<void> {
  if (!(await devices.remove(userId, id))) throw new NotifyError('notify.not_found');
}
