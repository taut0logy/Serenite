import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';

export type Db = PrismaClient;
export type Tx = Prisma.TransactionClient;

export const createPrisma = (url: string): Db =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

export const inTx = <R>(db: Db | Tx, fn: (tx: Tx) => Promise<R>): Promise<R> =>
  '$transaction' in db ? db.$transaction(fn) : fn(db);
