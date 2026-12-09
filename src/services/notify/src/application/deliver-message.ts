import type { DeliverMessage } from '@serenite/contracts';
import { renderContactMessage } from '../domain/contact-templates.js';
import { NotifyError, type MailSender, type SmsSender } from './ports.js';

export async function deliverMessage(
  msg: DeliverMessage,
  deps: { mail: MailSender; sms: SmsSender; devOrigin?: string },
): Promise<void> {
  let rendered;
  try {
    rendered = renderContactMessage(msg, deps.devOrigin);
  } catch {
    throw new NotifyError('notify.validation');
  }
  if (msg.channel === 'email') await deps.mail.send({ to: msg.to, ...rendered });
  else await deps.sms.send({ to: msg.to, template: msg.template, text: rendered.text });
}
