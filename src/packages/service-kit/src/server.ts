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
import type pino from 'pino';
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
}

// pino.Logger fits at runtime; its types lag behind fastify's logger interface.
function build(logger?: pino.Logger): ZodApp {
  const base = Fastify(logger ? { loggerInstance: logger } : {}) as unknown as FastifyInstance;
  const app = base.withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  const send = (reply: FastifyReply, err: unknown, url: string) => {
    const problem = toProblem(err, url);
    return reply.status(problem.status).type('application/problem+json').send(problem);
  };
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof AppError || isValidation(err)) void 0;
    else if (clientStatus(err)) req.log.warn(err);
    else req.log.error(err);
    return send(reply, err, req.url);
  });
  app.setNotFoundHandler((req, reply) => send(reply, new AppError('not_found', 404), req.url));
  return app;
}

const passes = async (check: ReadinessCheck): Promise<boolean> =>
  Promise.resolve()
    .then(check)
    .catch(() => false);

// eslint-disable-next-line @typescript-eslint/require-await -- async keeps the contract
export async function createService(opts: ServiceOptions): Promise<ServiceApp> {
  const pub = build(opts.logger);
  const internal = build(opts.logger);
  const checks = opts.readiness ?? [];
  internal.get('/healthz', () => ({ status: 'ok' }));
  internal.get('/readyz', async () => {
    if (!(await Promise.all(checks.map(passes))).every(Boolean)) {
      throw new AppError('service.not_ready', 503);
    }
    return { status: 'ready' };
  });
  return {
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
  };
}
