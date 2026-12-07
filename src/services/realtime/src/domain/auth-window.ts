import { RT_LIMITS } from '@serenite/contracts';

export const reauthAt = (exp: Date, now = new Date()): Date =>
  new Date(Math.max(exp.getTime() - RT_LIMITS.reauthLeadMs, now.getTime()));

export const isExpired = (exp: Date, now: Date): boolean => now.getTime() >= exp.getTime();
