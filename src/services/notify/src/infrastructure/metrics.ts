import { zeroedCounter } from '@serenite/service-kit';
import type { DeliveryResult, Signals } from '../application/ports.js';

const CHANNELS = ['email', 'push'] as const;
const RESULTS: DeliveryResult[] = ['sent', 'retry', 'failed', 'expired', 'gone', 'skipped'];

export function notifySignals(): Signals {
  const deliveries = zeroedCounter(
    'serenite.notify.deliveries',
    'Notification delivery outcomes',
    CHANNELS.flatMap((channel) => RESULTS.map((result) => ({ channel, result }))),
  );
  const unreached = zeroedCounter(
    'serenite.notify.escalation_unreached',
    'Support requests that found no staff to alert',
    [{}],
  );
  return {
    delivery: (channel, result) => deliveries.add(1, { channel, result }),
    escalationUnreached: () => unreached.add(1),
  };
}
