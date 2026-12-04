import { AsyncLocalStorage } from 'node:async_hooks';
import { enqueue } from '@serenite/service-kit';
import type { EventPublisher } from '../application/ports.js';
import type { Db, Tx } from './prisma.js';

const current = new AsyncLocalStorage<Tx>();

// Better Auth opens its transactions here, so events published inside them join them.
export const joinable = (db: Db): Db =>
  new Proxy(db, {
    get(target, key) {
      if (key === '$transaction') {
        return (fn: (tx: Tx) => Promise<unknown>): Promise<unknown> =>
          target.$transaction((tx) => current.run(tx, () => fn(tx)));
      }
      const value: unknown = Reflect.get(target, key);
      return typeof value === 'function' ? (value as () => unknown).bind(target) : value;
    },
  });

export const outboxPublisher = (db: Db): EventPublisher => ({
  publish: async (def, args) => {
    await enqueue(current.getStore() ?? db, def, { ...args, aggregateVersion: 1 });
  },
});
