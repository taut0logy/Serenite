import nodemailer, { type NodemailerError } from 'nodemailer';
import { MailError, type MailSender, type OutgoingMail } from '../application/ports.js';

export class SmtpMailSender implements MailSender {
  private readonly transport;

  constructor(
    url: string,
    private readonly from: string,
  ) {
    // Short timeouts keep a hung relay well inside the consumer's transaction timeout.
    this.transport = nodemailer.createTransport({
      url,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }

  async send(m: OutgoingMail): Promise<{ messageId: string }> {
    try {
      const info = await this.transport.sendMail({ from: this.from, ...m });
      return { messageId: info.messageId };
    } catch (e) {
      throw toMailError(e as NodemailerError);
    }
  }
}

// Only a refused recipient is the address's fault; relay or sender rejections are retried.
export const toMailError = (err: NodemailerError): MailError =>
  new MailError(
    `smtp ${err.responseCode ?? err.code ?? 'error'} at ${err.command ?? 'send'}`,
    err.command === 'RCPT TO' && err.permanent === true,
    err.response ?? err.message,
  );
