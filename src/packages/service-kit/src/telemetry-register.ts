import { register } from 'node:module';
import { FastifyOtelInstrumentation } from '@fastify/otel';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { NodeSDK } from '@opentelemetry/sdk-node';
import './telemetry.js';

// ESM needs the loader hook in place before fastify and pg are imported.
register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);

// Load with `node --import @serenite/service-kit/telemetry`; OTEL_SERVICE_NAME turns it on.
export function initTelemetry(opts: { serviceName: string; otlpEndpoint?: string }): {
  shutdown(): Promise<void>;
} {
  if (opts.otlpEndpoint) process.env.OTEL_EXPORTER_OTLP_ENDPOINT = opts.otlpEndpoint;
  process.env.OTEL_SERVICE_NAME = opts.serviceName;
  // Everything else (notably fs) stays off.
  process.env.OTEL_NODE_ENABLED_INSTRUMENTATIONS ??= 'http,pg,undici';
  const sdk = new NodeSDK({
    instrumentations: [
      getNodeAutoInstrumentations(),
      new FastifyOtelInstrumentation({ registerOnInitialization: true }),
    ],
  });
  sdk.start();
  return { shutdown: () => sdk.shutdown() };
}

if (process.env.OTEL_SERVICE_NAME) initTelemetry({ serviceName: process.env.OTEL_SERVICE_NAME });
