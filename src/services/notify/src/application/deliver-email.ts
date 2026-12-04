import type { EventEnvelope } from '@serenite/contracts';
import type { EmailRequest } from '../domain/email-request.js';
import { renderEmail } from '../domain/templates.js';
import { MailError, type DeliveryLog, type MailSender } from './ports.js';

const LIMIT = 5;
const WINDOW_MINUTES = 60;

export async function deliverEmail(
  event: EventEnvelope<EmailRequest>,
  deps: { mail: MailSender; deliveries: DeliveryLog; devOrigin?: string },
): Promise<void> {
  const { mail, deliveries } = deps;
  const to = event.data.to.toLowerCase();
  const base = { eventId: event.id, template: event.data.template, to };
  if (await deliveries.isSuppressed(to)) {
    return deliveries.record({ ...base, status: 'suppressed' });
  }
  if ((await deliveries.sentWithin(to, WINDOW_MINUTES)) >= LIMIT) {
    return deliveries.record({ ...base, status: 'throttled' });
  }
  const rendered = renderEmail(event.data, 'en', deps.devOrigin);
  try {
    const { messageId } = await mail.send({ to: event.data.to, ...rendered });
    await deliveries.record({ ...base, status: 'sent', messageId });
  } catch (err) {
    if (!(err instanceof MailError && err.permanent)) throw err;
    await deliveries.record({ ...base, status: 'failed', error: err.detail ?? err.message });
    await deliveries.suppress(to, err.message);
  }
}
