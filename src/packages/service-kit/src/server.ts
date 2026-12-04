import Fastify, {
  type FastifyBaseLogger,
  type FastifyInstance,
  type FastifyReply,
  type RawServerDefault,
} from 'fastify';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { Problem } from '@serenite/contracts';
import type pino from 'pino';
import { createLogger } from './logger.js';
import { AppError, clientStatus, isValidation, toProblem } from './errors.js';

export type ZodApp = FastifyInstance<
  RawServerDefault,
  IncomingMessage,
  ServerResponse,
  FastifyBaseLogger,
  ZodTypeProvider
>;

export type ReadinessCheck = () => Promise<boolean>;

export interface ServiceApp {
  public: ZodApp;
  internal: ZodApp;
  start(): Promise<void>;
  stop(): Promise<void>;
}

export interface ServiceOptions {
  name: string;
  publicPort: number;
  internalPort: number;
  readiness?: ReadinessCheck[];
  logger?: pino.Logger;
  // Prefixes whose request and response bodies must never reach logs or error detail.
  sensitiveRoutes?: string[];
}

// pino.Logger fits at runtime; its types lag behind fastify's logger interface.
function build(logger: pino.Logger, sensitive: string[]): ZodApp {
  const base = Fastify({ loggerInstance: logger }) as unknown as FastifyInstance;
  const app = base.withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  const send = (reply: FastifyReply, problem: Problem) =>
    reply.status(problem.status).type('application/problem+json').send(problem);
  app.setErrorHandler((err, req, reply) => {
    const problem = toProblem(err, req.url);
    // Error text may echo input, so sensitive routes log and return codes only.
    if (sensitive.some((p) => req.url.startsWith(p))) {
      delete problem.detail;
      const level = problem.status >= 500 ? 'error' : 'warn';
      req.log[level]({ code: problem.code, status: problem.status }, 'request failed');
      return send(reply, problem);
    }
    if (problem.status >= 500) req.log.error(err);
    else if (clientStatus(err) !== undefined && !isValidation(err)) req.log.warn(err);
    return send(reply, problem);
  });
  app.setNotFoundHandler((req, reply) =>
    send(reply, toProblem(new AppError('not_found', 404), req.url)),
  );
  return app;
}

const passes = async (check: ReadinessCheck): Promise<boolean> =>
  Promise.resolve()
    .then(check)
    .catch(() => false);

export function createService(opts: ServiceOptions): Promise<ServiceApp> {
  const logger =
    opts.logger ??
    createLogger({
      service: opts.name,
      level: process.env.LOG_LEVEL ?? (process.env.VITEST ? 'silent' : 'info'),
    });
  const pub = build(logger, opts.sensitiveRoutes ?? []);
  const internal = build(logger, opts.sensitiveRoutes ?? []);
  const checks = opts.readiness ?? [];
  internal.get('/healthz', () => ({ status: 'ok' }));
  internal.get('/readyz', async () => {
    if (!(await Promise.all(checks.map(passes))).every(Boolean)) {
      throw new AppError('service.not_ready', 503);
    }
    return { status: 'ready' };
  });
  return Promise.resolve({
    public: pub,
    internal,
    start: async () => {
      await pub.listen({ port: opts.publicPort, host: '0.0.0.0' });
      await internal.listen({ port: opts.internalPort, host: '0.0.0.0' });
    },
    stop: async () => {
      await pub.close();
      await internal.close();
    },
  });
}
