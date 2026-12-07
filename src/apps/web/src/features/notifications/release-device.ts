import { clearDraft } from './preferences-draft';
import { removeDevice } from './notifications-api';
import { disablePush, forgetDevice, storedDeviceId } from './push';

const LIMIT_MS = 3000;

export async function releaseDevice(): Promise<void> {
  clearDraft();
  const id = storedDeviceId();
  if (!id) return;
  const work = async () => {
    await removeDevice(id, false).catch(() => undefined);
    await disablePush().catch(() => undefined);
  };
  await Promise.race([work(), new Promise((resolve) => setTimeout(resolve, LIMIT_MS))]);
  forgetDevice();
}
