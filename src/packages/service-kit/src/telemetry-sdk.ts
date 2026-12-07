import { register } from 'node:module';
import { FastifyOtelInstrumentation } from '@fastify/otel';
import { trace } from '@opentelemetry/api';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { scrubProcessor } from './telemetry-scrub.js';

// ESM needs the loader hook in place before fastify, pg and pino are imported.
register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);

const HEALTH = new Set(['/healthz', '/readyz']);
const path = (url?: string): string => (url ?? '').split('?')[0] ?? '';

process.env.OTEL_SEMCONV_STABILITY_OPT_IN ??= 'http,database';
process.env.OTEL_METRIC_EXPORT_INTERVAL ??= '15000';
process.env.OTEL_EXPORTER_OTLP_PROTOCOL ??= 'http/protobuf';
const attrs = process.env.OTEL_RESOURCE_ATTRIBUTES;
if (!attrs?.includes('service.namespace=')) {
  process.env.OTEL_RESOURCE_ATTRIBUTES = [attrs, 'service.namespace=serenite']
    .filter(Boolean)
    .join(',');
}
process.env.OTEL_NODE_ENABLED_INSTRUMENTATIONS = 'http,pg,undici,pino,runtime-node';

const sdk = new NodeSDK({
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-http': {
        ignoreIncomingRequestHook: (req) => HEALTH.has(path(req.url)),
      },
      '@opentelemetry/instrumentation-pg': {
        enhancedDatabaseReporting: false,
        requireParentSpan: true,
      },
    }),
    new FastifyOtelInstrumentation({
      registerOnInitialization: true,
      ignorePaths: (opts) => HEALTH.has(path(opts.url)),
      recordExceptions: false,
    }),
  ],
});
sdk.start();

// NodeSDK takes no extra processor beside its env-built exporters, so the scrubber joins the list.
const provider = (trace.getTracerProvider() as unknown as { getDelegate(): unknown }).getDelegate();
const list = (provider as { _activeSpanProcessor?: { _spanProcessors?: unknown[] } })
  ._activeSpanProcessor?._spanProcessors;
if (!list) throw new Error('telemetry: tracer provider shape changed, spans cannot be scrubbed');
list.unshift(scrubProcessor);

process.once('SIGTERM', () => void sdk.shutdown().catch(() => undefined));
