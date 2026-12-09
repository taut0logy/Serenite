import type { preHandlerHookHandler } from 'fastify';
import { AppError } from './errors.js';

export const actorLimit = (opts: {
  max: number;
  windowMs: number;
  now?: () => number;
}): preHandlerHookHandler => {
  const now = opts.now ?? Date.now;
  const hits = new Map<string, number[]>();
  return (req, _reply, done) => {
    if (!req.user) return done();
    const t = now();
    const recent = (hits.get(req.user.userId) ?? []).filter((at) => t - at < opts.windowMs);
    if (recent.length >= opts.max) return done(new AppError('request.rate_limited', 429));
    recent.push(t);
    hits.set(req.user.userId, recent);
    if (hits.size > 10_000) {
      for (const [id, list] of hits) if (t - (list.at(-1) ?? 0) >= opts.windowMs) hits.delete(id);
    }
    done();
  };
};
