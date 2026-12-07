import webpush from 'web-push';
import type { PushSender } from '../application/ports.js';
import type { Vapid } from './vapid-key.js';

export interface WebPushConfig {
  vapid: Vapid;
  allowHosts: string[];
  allowHttpForTests?: boolean;
  fetch?: typeof fetch;
  log?: { warn(obj: object, msg: string): void };
}

const TIMEOUT_MS = 10_000;

const hostAllowed = (host: string, allow: string[]): boolean =>
  allow.some((a) => (a.startsWith('*.') ? host.endsWith(a.slice(1)) : host === a));

export function createWebPushSender(cfg: WebPushConfig): PushSender {
  const doFetch = cfg.fetch ?? fetch;
  const allow = cfg.allowHosts.map((h) => h.trim().toLowerCase()).filter((h) => h.length > 2);
  const refuse = (code: string) => {
    cfg.log?.warn({ code }, 'push endpoint refused');
    return 'failed' as const;
  };
  return {
    async send(device, payload, opts) {
      let url: URL;
      try {
        url = new URL(device.endpoint);
      } catch {
        return refuse('endpoint_not_allowed');
      }
      const scheme =
        url.protocol === 'https:' || (cfg.allowHttpForTests && url.protocol === 'http:');
      const plainPort = cfg.allowHttpForTests || url.port === '';
      if (
        !scheme ||
        !plainPort ||
        url.username ||
        url.password ||
        !hostAllowed(url.hostname, allow)
      ) {
        return refuse('endpoint_not_allowed');
      }
      let details: ReturnType<typeof webpush.generateRequestDetails>;
      try {
        details = webpush.generateRequestDetails(
          { endpoint: url.href, keys: { p256dh: device.p256dh, auth: device.auth } },
          payload,
          {
            vapidDetails: cfg.vapid,
            TTL: opts.ttlSec,
            urgency: opts.urgency,
            topic: opts.topic,
            contentEncoding: 'aes128gcm',
          },
        );
      } catch {
        return refuse('request_invalid');
      }
      const headers = Object.fromEntries(
        Object.entries(details.headers as Record<string, string | number>)
          .filter(([k]) => k !== 'Content-Length')
          .map(([k, v]) => [k, String(v)]),
      );
      try {
        const res = await doFetch(url.href, {
          method: 'POST',
          headers,
          body: new Uint8Array(details.body as Buffer),
          redirect: 'manual',
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        await res.body?.cancel();
        if (res.ok) return 'sent';
        if (res.status === 404 || res.status === 410) return 'gone';
        return res.status === 429 || res.status >= 500 ? 'retry' : 'failed';
      } catch {
        cfg.log?.warn({ code: 'push_network' }, 'push request failed');
        return 'retry';
      }
    },
  };
}
