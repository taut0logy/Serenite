export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface MailSender {
  send(m: OutgoingMail): Promise<{ messageId: string }>;
}

export class MailError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

export type DeliveryStatus = 'sent' | 'failed' | 'suppressed' | 'throttled';

export interface Delivery {
  eventId: string;
  template: string;
  to: string;
  status: DeliveryStatus;
  messageId?: string;
  error?: string;
}

export interface DeliveryLog {
  isSuppressed(to: string): Promise<boolean>;
  sentWithin(to: string, minutes: number): Promise<number>;
  record(d: Delivery): Promise<void>;
  suppress(to: string, reason: string): Promise<void>;
}
