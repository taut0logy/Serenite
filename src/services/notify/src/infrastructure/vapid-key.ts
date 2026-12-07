import { createPrivateKey } from 'node:crypto';

export interface Vapid {
  subject: string;
  publicKey: string;
  privateKey: string;
}

export function loadVapid(env: Record<string, string | undefined>): Vapid | null {
  const encoded = env['NOTIFY_VAPID_PRIVATE_KEY'];
  const subject = env['NOTIFY_VAPID_SUBJECT'];
  if (!encoded && !subject) {
    if (env['NODE_ENV'] === 'production') throw new Error('NOTIFY_VAPID_* must be set');
    return null;
  }
  if (!encoded || !subject) throw new Error('NOTIFY_VAPID_PRIVATE_KEY and _SUBJECT go together');
  if (!/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s/]+\S*)$/.test(subject)) {
    throw new Error('NOTIFY_VAPID_SUBJECT must be a mailto: or https: URL');
  }
  const key = createPrivateKey(Buffer.from(encoded, 'base64').toString('utf8'));
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
    throw new Error('NOTIFY_VAPID_PRIVATE_KEY must be a P-256 key');
  }
  const { x, y, d } = key.export({ format: 'jwk' });
  if (!x || !y || !d) throw new Error('NOTIFY_VAPID_PRIVATE_KEY is not a private key');
  const publicKey = Buffer.concat([
    Buffer.of(4),
    Buffer.from(x, 'base64url'),
    Buffer.from(y, 'base64url'),
  ]);
  return { subject, publicKey: publicKey.toString('base64url'), privateKey: d };
}
