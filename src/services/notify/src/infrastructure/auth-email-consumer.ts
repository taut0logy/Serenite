import type { JetStreamClient } from '@nats-io/jetstream';
import { EmailRequested } from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { deliverEmail } from '../application/deliver-email.js';
import type { MailSender } from '../application/ports.js';
import type { EmailRequest } from '../domain/email-request.js';
import { PrismaDeliveryLog } from './prisma-delivery-log.js';
import type { Db, Tx } from './prisma.js';

export function startAuthEmailConsumer(opts: {
  js: JetStreamClient;
  db: Db;
  durable: string;
  mail: MailSender;
  devOrigin?: string;
  log: pino.Logger;
}) {
  const { mail, devOrigin, ...rest } = opts;
  return startConsumer<EmailRequest, Tx>({
    ...rest,
    stream: 'AUTH_EMAIL',
    def: EmailRequested,
    handler: (event, tx) =>
      deliverEmail(event, {
        mail,
        deliveries: new PrismaDeliveryLog(tx),
        ...(devOrigin !== undefined && { devOrigin }),
      }),
  });
}
