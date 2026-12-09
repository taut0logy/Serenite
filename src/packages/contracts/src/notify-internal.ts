import { z } from 'zod';

export const DeliverMessage = z.strictObject({
  channel: z.enum(['sms', 'email']),
  to: z.string().min(3).max(254),
  template: z.enum(['contact_invite', 'contact_alert']),
  locale: z.enum(['en', 'bn']),
  params: z.strictObject({ senderName: z.string().min(1).max(60), link: z.url().optional() }),
});
export type DeliverMessage = z.infer<typeof DeliverMessage>;
