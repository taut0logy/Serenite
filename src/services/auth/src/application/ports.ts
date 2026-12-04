import type { EventDef } from '@serenite/contracts';

export interface EventPublisher {
  publish<T>(def: EventDef<T>, args: { subject: string; data: T }): Promise<void>;
}

export type Clock = () => Date;
