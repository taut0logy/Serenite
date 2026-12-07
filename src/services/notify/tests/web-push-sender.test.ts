import { expect, test, vi } from 'vitest';
import { createWebPushSender } from '../src/infrastructure/web-push-sender.js';

const vapid = { subject: 'mailto:a@b.test', publicKey: 'x', privateKey: 'y' };
const opts = { ttlSec: 60, urgency: 'normal', topic: 'reassess_due' } as const;

test('endpoints outside the allow list, plain http, with credentials or odd ports are never fetched', async () => {
  const fetch = vi.fn();
  const sender = createWebPushSender({
    vapid,
    allowHosts: ['fcm.googleapis.com', '*.push.apple.com'],
    fetch,
  });
  const endpoints = [
    'https://169.254.169.254/latest',
    'https://127.0.0.1/x',
    'https://localhost/x',
    'https://fcm.googleapis.com.evil.test/x',
    'https://evilfcm.googleapis.com/x',
    'https://push.apple.com/x',
    'https://evil.test/fcm.googleapis.com',
    'https://u:p@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/x',
    'http://fcm.googleapis.com/x',
    'not a url',
  ];
  for (const endpoint of endpoints) {
    expect(await sender.send({ endpoint, p256dh: 'p', auth: 'a' }, '{}', opts)).toBe('failed');
  }
  expect(fetch).not.toHaveBeenCalled();
});
