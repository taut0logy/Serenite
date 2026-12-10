import type { DeliverMessage } from '@serenite/contracts';
import { renderContactMessage } from '../domain/contact-templates.js';
import { publicCrisis } from './crisis-numbers.js';
import type { CrisisStore } from './crisis-ports.js';
import { NotifyError, type MailSender, type SmsSender } from './ports.js';

export async function deliverMessage(
  msg: DeliverMessage,
  deps: {
    mail: MailSender;
    sms: SmsSender;
    crisis?: CrisisStore;
    warn?: (m: string) => void;
    devOrigin?: string;
  },
): Promise<void> {
  const entries = deps.crisis ? (await publicCrisis(deps.crisis, deps.warn)).entries : undefined;
  let rendered;
  try {
    rendered = renderContactMessage(msg, deps.devOrigin, entries);
  } catch {
    throw new NotifyError('notify.validation');
  }
  if (msg.channel === 'email') await deps.mail.send({ to: msg.to, ...rendered });
  else await deps.sms.send({ to: msg.to, template: msg.template, text: rendered.text });
}
