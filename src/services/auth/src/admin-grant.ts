import { parseArgs } from 'node:util';
import { randomUUID } from 'node:crypto';
import { ROLES, type Role } from '@serenite/contracts';
import { ensureKitSchema } from '@serenite/service-kit';
import { grantRole } from './application/grant-role.js';
import { createAdminUsers } from './infrastructure/prisma-admin-users.js';
import { createPrisma } from './infrastructure/prisma.js';

const args = process.argv.slice(2);
if (args[0] === '--') args.shift();
const { values } = parseArgs({
  args,
  options: {
    email: { type: 'string' },
    role: { type: 'string' },
    reason: { type: 'string' },
  },
});
const { email, role, reason } = values;
const url = process.env['DATABASE_URL'];
if (!url || !email || !role || !reason || !ROLES.includes(role as Role)) {
  process.stderr.write(
    `usage: admin:grant -- --email <email> --role <${ROLES.join('|')}> --reason <text> (DATABASE_URL set)\n`,
  );
  process.exit(2);
}
const db = createPrisma(url);
try {
  await ensureKitSchema(db);
  const clock = () => new Date();
  await grantRole(
    { users: createAdminUsers(db, clock), clock, newId: randomUUID },
    { email, role: role as Role, reason: reason.slice(0, 500) },
  );
  process.stdout.write(`granted ${role}\n`);
} catch (err) {
  process.stderr.write(`failed: ${err instanceof Error ? err.message : 'unknown error'}\n`);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
