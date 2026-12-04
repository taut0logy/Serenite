import { STATUS_CODES } from 'node:http';
import { AppError, type ZodApp } from '@serenite/service-kit';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest } from 'fastify';

const SKIPPED = new Set(['content-length', 'content-type', 'content-encoding', 'set-cookie']);

const problemCode = (body: unknown, status: number): string => {
  const code = (body as { code?: unknown } | null)?.code;
  const name = typeof code === 'string' && code ? code : (STATUS_CODES[status] ?? 'error');
  return `auth.${name.replace(/[^A-Za-z0-9]+/g, '_').toLowerCase()}`;
};

export type Forward = (req: FastifyRequest, reply: FastifyReply) => Promise<Response>;

export const forwardTo =
  (auth: { handler(req: Request): Promise<Response> }): Forward =>
  async (req, reply) => {
    const url = new URL(req.url, `${req.protocol}://${req.host}`);
    // Dot segments would reach a guarded Better Auth route past its Fastify guard.
    if (url.pathname !== req.url.split('?')[0]) throw new AppError('auth.not_found', 404);
    const res = await auth.handler(
      new Request(url, {
        method: req.method,
        headers: fromNodeHeaders(req.headers),
        ...(req.body !== undefined && { body: JSON.stringify(req.body) }),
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

export function registerAuthRoutes(app: ZodApp, forward: Forward): void {
  app.route({
    method: ['GET', 'POST'],
    url: '/v1/auth/*',
    handler: async (req, reply) => {
      const res = await forward(req, reply);
      const type = res.headers.get('content-type');
      if (type) void reply.type(type);
      return reply.status(res.status).send(res.body ? Buffer.from(await res.arrayBuffer()) : null);
    },
  });
}
