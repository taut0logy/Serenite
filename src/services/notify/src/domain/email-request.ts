import type { EmailRequested, EventDef } from '@serenite/contracts';

export type EmailRequest = typeof EmailRequested extends EventDef<infer T> ? T : never;
