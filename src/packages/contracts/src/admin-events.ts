import { z } from 'zod';
import { defineEvent } from './events.js';
import type { ServiceName } from './permissions.js';

export const adminActionEvent = (service: ServiceName) =>
  defineEvent({
    service,
    aggregate: 'admin',
    name: 'action',
    version: 1,
    data: z.strictObject({
      actorId: z.string().min(1),
      actorRole: z.string().min(1),
      action: z.string().min(1),
      targetType: z.string().min(1),
      targetId: z.string().min(1),
      reason: z.string().max(500).optional(),
      requestId: z.string().min(1),
      at: z.iso.datetime(),
    }),
  });

export const GroupsAdminAction = adminActionEvent('groups');
export const ProfileAdminAction = adminActionEvent('profile');
export const NotifyAdminAction = adminActionEvent('notify');
export const AnalyticsAdminAction = adminActionEvent('analytics');
export const AssistantAdminAction = adminActionEvent('assistant');
