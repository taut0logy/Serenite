import { createHmac, randomBytes } from 'node:crypto';

export interface IceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

const TTL_SECONDS = 4 * 3600;

export function iceServers(cfg: { urls: string[]; secret: string }, now: Date): IceServer[] {
  const stun = cfg.urls.filter((u) => u.startsWith('stun'));
  const turn = cfg.urls.filter((u) => !u.startsWith('stun'));
  const out: IceServer[] = stun.length > 0 ? [{ urls: stun }] : [];
  if (turn.length > 0) {
    const username = `${Math.floor(now.getTime() / 1000) + TTL_SECONDS}:${randomBytes(8).toString('hex')}`;
    const credential = createHmac('sha1', cfg.secret).update(username).digest('base64');
    out.push({ urls: turn, username, credential });
  }
  return out;
}
