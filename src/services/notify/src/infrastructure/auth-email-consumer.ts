import type { JetStreamClient } from '@nats-io/jetstream';
import { EmailRequested, SERVICE_POLICY } from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { deliverEmail } from '../application/deliver-email.js';
import type { MailSender } from '../application/ports.js';
import type { EmailRequest } from '../domain/email-request.js';
import { PrismaDeliveryLog } from './prisma-delivery-log.js';
import type { Db, Tx } from './prisma.js';

const policy = SERVICE_POLICY.notify.consume.find((c) => c.filter === EmailRequested.type);
if (!policy) throw new Error('SERVICE_POLICY has no notify consumer for email requests');
export const AUTH_EMAIL = policy;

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
    stream: AUTH_EMAIL.stream,
    def: EmailRequested,
    handler: (event, tx) =>
      deliverEmail(event, {
        mail,
        deliveries: new PrismaDeliveryLog(tx),
        ...(devOrigin !== undefined && { devOrigin }),
      }),
  });
}
