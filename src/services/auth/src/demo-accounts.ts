import { randomBytes, randomUUID } from 'node:crypto';
import type { Role } from '@serenite/contracts';
import { ensureKitSchema } from '@serenite/service-kit';
import { grantRole } from './application/grant-role.js';
import { parseSecrets } from './config.js';
import { createAuth } from './infrastructure/better-auth.js';
import { createAdminUsers } from './infrastructure/prisma-admin-users.js';
import { createPrisma } from './infrastructure/prisma.js';

const ACCOUNTS: readonly { who: string; role?: Role }[] = [
  { who: 'member' },
  { who: 'facilitator', role: 'facilitator' },
  { who: 'responder', role: 'responder' },
  { who: 'admin', role: 'admin' },
];

const origin = process.env['WEB_ORIGIN'] ?? '';
// Ready-made accounts must never exist on a site other people can reach.
if (!['127.0.0.1', 'localhost'].includes(URL.canParse(origin) ? new URL(origin).hostname : '')) {
  process.stderr.write('demo accounts need a loopback WEB_ORIGIN\n');
  process.exit(2);
}
const db = createPrisma(process.env['DATABASE_URL'] ?? '');
try {
  await ensureKitSchema(db);
  const clock = () => new Date();
  const secret = parseSecrets(process.env).BETTER_AUTH_SECRET;
  const config = { baseURL: origin, webOrigin: origin, secret, socialProviders: {} };
  const { internalAdapter, password } = await createAuth({ db, clock, config }).$context;
  const plain = `demo-${randomBytes(6).toString('hex')}`;
  const hash = await password.hash(plain);
  const users = createAdminUsers(db, clock);
  for (const { who, role } of ACCOUNTS) {
    const email = `${who}@demo.test`;
    const existing = await users.byEmail(email);
    if (existing) await internalAdapter.updatePassword(existing.id, hash);
    else {
      const name = `Demo ${who[0]!.toUpperCase()}${who.slice(1)}`;
      const { id } = await internalAdapter.createUser(
        { name, email, emailVerified: true },
        { method: 'email-password' },
      );
      await internalAdapter.linkAccount({
        userId: id,
        accountId: id,
        providerId: 'credential',
        password: hash,
      });
      if (role)
        await grantRole({ users, clock, newId: randomUUID }, { email, role, reason: 'demo' });
    }
    process.stdout.write(`  ${email.padEnd(24)} ${plain}\n`);
  }
} finally {
  await db.$disconnect();
}
