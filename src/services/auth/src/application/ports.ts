import type { EventDef } from '@serenite/contracts';

export interface EventPublisher {
  publish<T>(def: EventDef<T>, args: { subject: string; data: T }): Promise<void>;
}

export type Clock = () => Date;

export interface UserPurge {
  // `onDeleted` runs inside the deleting transaction.
  deleteUnverified(
    createdBefore: Date,
    limit: number,
    onDeleted: (userId: string) => Promise<void>,
  ): Promise<number>;
}
