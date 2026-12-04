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
      const err = e as NodemailerError;
      throw new MailError(err.response ?? err.message, err.permanent === true, { cause: e });
    }
  }
}
