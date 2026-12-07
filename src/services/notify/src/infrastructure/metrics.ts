import { meter } from '@serenite/service-kit';
import type { Signals } from '../application/ports.js';

export function notifySignals(): Signals {
  const deliveries = meter().createCounter('serenite.notify.deliveries', {
    description: 'Notification delivery outcomes',
  });
  const unreached = meter().createCounter('serenite.notify.escalation_unreached', {
    description: 'Support requests that found no staff to alert',
  });
  return {
    delivery: (channel, result) => deliveries.add(1, { channel, result }),
    escalationUnreached: () => unreached.add(1),
  };
}
