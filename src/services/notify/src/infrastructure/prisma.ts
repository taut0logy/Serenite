import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';

export type Db = PrismaClient;
export type Tx = Prisma.TransactionClient;

// The consumer holds its transaction open across the SMTP send.
export const createPrisma = (url: string): Db =>
  new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
    transactionOptions: { timeout: 60_000 },
  });
