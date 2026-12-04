import { AsyncLocalStorage } from 'node:async_hooks';
import {
  context,
  ROOT_CONTEXT,
  trace,
  TraceFlags,
  type Context,
  type ContextManager,
} from '@opentelemetry/api';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { NodeSDK } from '@opentelemetry/sdk-node';

class AlsContextManager implements ContextManager {
  private readonly als = new AsyncLocalStorage<Context>();
  active = (): Context => this.als.getStore() ?? ROOT_CONTEXT;
  with<A extends unknown[], F extends (...args: A) => ReturnType<F>>(
    ctx: Context,
    fn: F,
    thisArg?: ThisParameterType<F>,
    ...args: A
  ): ReturnType<F> {
    return this.als.run(ctx, () => fn.call(thisArg, ...args));
  }
  bind<T>(ctx: Context, target: T): T {
    if (typeof target !== 'function') return target;
    return ((...args: unknown[]) =>
      this.als.run(ctx, () => (target as (...a: unknown[]) => unknown)(...args))) as T;
  }
  enable = (): this => this;
  disable = (): this => this;
}

// Registered at import so trace helpers work without an exporter. First registration wins.
context.setGlobalContextManager(new AlsContextManager());

const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;

export function currentTraceparent(): string | undefined {
  const sc = trace.getActiveSpan()?.spanContext();
  if (!sc || !trace.isSpanContextValid(sc)) return undefined;
  return `00-${sc.traceId}-${sc.spanId}-${sc.traceFlags.toString(16).padStart(2, '0')}`;
}

export function runWithTraceparent<R>(
  traceparent: string | undefined,
  fn: () => Promise<R>,
): Promise<R> {
  const m = traceparent ? TRACEPARENT.exec(traceparent) : null;
  if (!m) return fn();
  const [, traceId = '', spanId = '', flags = '00'] = m;
  const ctx = trace.setSpanContext(context.active(), {
    traceId,
    spanId,
    traceFlags: parseInt(flags, 16) & TraceFlags.SAMPLED,
    isRemote: true,
  });
  return context.with(ctx, fn);
}

// Call before any other import in a service entry so instrumentation can patch them.
export function initTelemetry(opts: { serviceName: string; otlpEndpoint?: string }): {
  shutdown(): Promise<void>;
} {
  if (opts.otlpEndpoint) process.env.OTEL_EXPORTER_OTLP_ENDPOINT = opts.otlpEndpoint;
  process.env.OTEL_SERVICE_NAME = opts.serviceName;
  // Everything else (notably fs) stays off.
  process.env.OTEL_NODE_ENABLED_INSTRUMENTATIONS ??= 'http,fastify,pg,undici';
  const sdk = new NodeSDK({ instrumentations: [getNodeAutoInstrumentations()] });
  sdk.start();
  return { shutdown: () => sdk.shutdown() };
}
