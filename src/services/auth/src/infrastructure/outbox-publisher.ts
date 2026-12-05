import { AsyncLocalStorage } from 'node:async_hooks';
import { enqueue } from '@serenite/service-kit';
import type { EventPublisher } from '../application/ports.js';
import type { Db, Tx } from './prisma.js';

// Better Auth opens its transactions through `db`, so events published inside them join them.
export function transactionalOutbox(raw: Db): { db: Db; events: EventPublisher } {
  const current = new AsyncLocalStorage<Tx>();
  const $transaction = (arg: unknown, ...rest: unknown[]): unknown =>
    typeof arg === 'function'
      ? raw.$transaction(
          (tx) => current.run(tx, () => (arg as (tx: Tx) => Promise<unknown>)(tx)),
          ...(rest as []),
        )
      : (raw.$transaction as (...a: unknown[]) => unknown)(arg, ...rest);
  const db = new Proxy(raw, {
    get(target, key) {
      if (key === '$transaction') return $transaction;
      const value: unknown = Reflect.get(target, key);
      return typeof value === 'function' ? (value as () => unknown).bind(target) : value;
    },
  });
  const events: EventPublisher = {
    publish: async (def, args) => {
      await enqueue(current.getStore() ?? raw, def, { aggregateVersion: 1, ...args });
    },
  };
  return { db, events };
}
