import { STATUS_CODES } from 'node:http';
import { AppError, type ZodApp } from '@serenite/service-kit';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest } from 'fastify';

const PLUGIN_ADMIN = /^\/v1\/auth\/admin(\/|$)/i;
const decoded = (path: string): string => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};
const REQUEST_SKIPPED = ['content-length', 'transfer-encoding'];
const SKIPPED = new Set(['content-length', 'content-type', 'content-encoding', 'set-cookie']);

const problemCode = (body: unknown, status: number): string => {
  const code = (body as { code?: unknown } | null)?.code;
  const name = typeof code === 'string' && code ? code : (STATUS_CODES[status] ?? 'error');
  if (status === 403 && name.startsWith('YOU_ARE_NOT_ALLOWED')) return 'auth.forbidden';
  if (name.startsWith('admin.')) return name;
  return `auth.${name.replace(/[^A-Za-z0-9]+/g, '_').toLowerCase()}`;
};

const rawBody = (body: unknown): Buffer | undefined =>
  Buffer.isBuffer(body) || body === undefined ? body : Buffer.from(JSON.stringify(body));

export type Forward = (req: FastifyRequest, reply: FastifyReply) => Promise<Response>;

export const forwardTo =
  (auth: { handler(req: Request): Promise<Response> }): Forward =>
  async (req, reply) => {
    const url = new URL(req.url, `${req.protocol}://${req.host}`);
    // Dot segments would reach a guarded Better Auth route past its Fastify guard.
    if (url.pathname !== req.url.split('?')[0]) throw new AppError('auth.not_found', 404);
    // The admin plugin's raw endpoints stay internal; our own admin routes are registered before this one.
    if (PLUGIN_ADMIN.test(decoded(url.pathname))) throw new AppError('auth.not_found', 404);
    const body = rawBody(req.body);
    const headers = fromNodeHeaders(req.headers);
    for (const name of REQUEST_SKIPPED) headers.delete(name);
    const res = await auth.handler(
      new Request(url, {
        method: req.method,
        headers,
        ...(body?.length ? { body: new Uint8Array(body) } : {}),
      }),
    );
    res.headers.forEach((value, key) => {
      if (!SKIPPED.has(key)) void reply.header(key, value);
    });
    const cookies = res.headers.getSetCookie();
    if (cookies.length) void reply.header('set-cookie', cookies);
    if (res.status >= 400) {
      const body: unknown = await res.json().catch(() => null);
      throw new AppError(problemCode(body, res.status), res.status);
    }
    return res;
  };

export const relay = async (res: Response, reply: FastifyReply): Promise<FastifyReply> => {
  const type = res.headers.get('content-type');
  if (type) void reply.type(type);
  return reply.status(res.status).send(res.body ? Buffer.from(await res.arrayBuffer()) : null);
};

export function registerAuthRoutes(app: ZodApp, forward: Forward): void {
  void app.register((raw, _opts, done) => {
    raw.removeAllContentTypeParsers();
    raw.addContentTypeParser('*', { parseAs: 'buffer' }, (_req, body, next) => next(null, body));
    raw.route({
      method: ['GET', 'POST'],
      url: '/v1/auth/*',
      schema: { hide: true },
      handler: async (req, reply) => relay(await forward(req, reply), reply),
    });
    done();
  });
}
