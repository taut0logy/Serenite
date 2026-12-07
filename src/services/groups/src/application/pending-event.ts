import type { EventDef } from '@serenite/contracts';

export type Clock = () => Date;

export interface PendingEvent {
  def: EventDef<never>;
  data: never;
}

export const pending = <T>(def: EventDef<T>, data: T): PendingEvent =>
  ({ def, data: def.data.parse(data) }) as unknown as PendingEvent;
