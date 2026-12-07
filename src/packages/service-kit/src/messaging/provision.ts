import {
  AckPolicy,
  DeliverPolicy,
  JetStreamApiCodes,
  JetStreamApiError,
  RetentionPolicy,
  StorageType,
  type ConsumerConfig,
  type JetStreamManager,
  type StreamConfig,
} from '@nats-io/jetstream';
import { SERVICE_POLICY, STREAMS, type ServicePolicy, type StreamSpec } from '@serenite/contracts';

const SECOND = 1_000_000_000;
const HOUR = 3600 * SECOND;

const isApiError = (e: unknown, code: JetStreamApiCodes): boolean =>
  e instanceof JetStreamApiError && e.apiError().err_code === code;

export async function ensureStream(
  jsm: JetStreamManager,
  opts: { name: string; subjects: string[]; maxAgeHours?: number },
): Promise<void> {
  const config: Partial<StreamConfig> & { name: string } = {
    name: opts.name,
    subjects: opts.subjects,
    storage: StorageType.File,
    retention: RetentionPolicy.Limits,
    max_age: (opts.maxAgeHours ?? 720) * HOUR,
    duplicate_window: 120 * SECOND,
  };
  try {
    await jsm.streams.info(opts.name);
  } catch (e) {
    if (!isApiError(e, JetStreamApiCodes.StreamNotFound)) throw e;
    await jsm.streams.add(config);
    return;
  }
  await jsm.streams.update(opts.name, config);
}

export const ensureDlqStream = (jsm: JetStreamManager): Promise<void> =>
  ensureStream(jsm, { name: 'DLQ', subjects: ['dlq.>'] });

export async function ensureConsumer(
  jsm: JetStreamManager,
  row: { stream: string; filter: string; durable: string; fromNow?: true },
): Promise<void> {
  const config: Partial<ConsumerConfig> = {
    durable_name: row.durable,
    filter_subject: row.filter,
    ack_policy: AckPolicy.Explicit,
    max_deliver: 5,
    backoff: [1, 10, 60, 600].map((s) => s * SECOND),
  };
  try {
    await jsm.consumers.info(row.stream, row.durable);
  } catch (e) {
    if (!isApiError(e, JetStreamApiCodes.ConsumerNotFound)) throw e;
    await jsm.consumers.add(row.stream, {
      ...config,
      ...(row.fromNow && { deliver_policy: DeliverPolicy.New }),
    });
    return;
  }
  await jsm.consumers.update(row.stream, row.durable, config);
}

// Admin only: services never call this, their NATS users cannot create streams.
export async function provisionMessaging(
  jsm: JetStreamManager,
  policy: Record<string, ServicePolicy> = SERVICE_POLICY,
  streams: ReadonlyArray<StreamSpec> = STREAMS,
): Promise<void> {
  for (const stream of streams) await ensureStream(jsm, stream);
  await ensureDlqStream(jsm);
  for (const { consume } of Object.values(policy)) {
    for (const row of consume) await ensureConsumer(jsm, row);
  }
}
