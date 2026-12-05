import { SERVICE_POLICY } from '@serenite/contracts';

// nats-server would accept an empty $NATS_<SVC>_PASSWORD and leave that user passwordless.
export function requirePasswords(env: NodeJS.ProcessEnv): void {
  const missing = ['ADMIN', ...Object.keys(SERVICE_POLICY).map((s) => s.toUpperCase())]
    .map((name) => `NATS_${name}_PASSWORD`)
    .filter((key) => !env[key]);
  if (missing.length) throw new Error(`empty NATS passwords: ${missing.join(', ')}`);
}
