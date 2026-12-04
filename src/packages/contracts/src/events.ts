import { z } from 'zod';
import { newEventId } from './uuidv7.js';

export const EVENT_TYPE_RE =
  /^[a-z]+\.[a-z][a-zA-Z]*\.[a-z][a-zA-Z]*(?:\.[a-z][a-zA-Z]*)?\.v[1-9]\d*$/;

export interface EventEnvelope<T> {
  specversion: '1.0';
  id: string;
  type: string;
  source: string;
  subject: string;
  time: string;
  aggregateVersion: number;
  traceparent?: string;
  data: T;
}

export interface EventDef<T> {
  type: string;
  service: string;
  data: z.ZodType<T>;
  envelope: z.ZodType<EventEnvelope<T>>;
}

export function defineEvent<T>(spec: {
  service: string;
  aggregate: string;
  name: string;
  version: number;
  data: z.ZodType<T>;
}): EventDef<T> {
  const type = `${spec.service}.${spec.aggregate}.${spec.name}.v${spec.version}`;
  if (!EVENT_TYPE_RE.test(type)) throw new Error(`invalid event type: ${type}`);
  const envelope = z.object({
    specversion: z.literal('1.0'),
    id: z.uuid(),
    type: z.literal(type),
    source: z.literal(spec.service),
    subject: z.string().min(1),
    time: z.iso.datetime(),
    aggregateVersion: z.number().int().nonnegative(),
    traceparent: z.string().optional(),
    data: spec.data,
  }) as unknown as z.ZodType<EventEnvelope<T>>;
  return { type, service: spec.service, data: spec.data, envelope };
}

export function buildEnvelope<T>(
  def: EventDef<T>,
  args: { subject: string; aggregateVersion: number; data: T; traceparent?: string; now?: Date },
): EventEnvelope<T> {
  return {
    specversion: '1.0',
    id: newEventId(),
    type: def.type,
    source: def.service,
    subject: args.subject,
    time: (args.now ?? new Date()).toISOString(),
    aggregateVersion: args.aggregateVersion,
    ...(args.traceparent !== undefined && { traceparent: args.traceparent }),
    data: args.data,
  };
}

export { newEventId };
