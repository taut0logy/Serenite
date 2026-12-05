import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import type { EligibilitySnapshot } from '@serenite/contracts';
import { createServiceTokenVerifier } from '@serenite/service-kit';
import { createLocalJWKSet, type JWK } from 'jose';

export type StubAnswer = EligibilitySnapshot | 'none' | 'error' | 'slow';

// Stands in for profile: checks the service token against groups' key, answers per user.
export async function startProfileStub(groupsJwk: JWK) {
  const answers = new Map<string, StubAnswer>();
  const verify = createServiceTokenVerifier({
    audience: 'profile',
    trusted: { groups: createLocalJWKSet({ keys: [groupsJwk] }) },
  });
  const server: Server = createServer((req, res) => {
    void (async () => {
      const userId = decodeURIComponent(
        req.url?.match(/^\/internal\/users\/([^/]+)\/eligibility$/)?.[1] ?? '',
      );
      try {
        await verify((req.headers.authorization ?? '').replace(/^Bearer /, ''));
      } catch {
        res.writeHead(401).end();
        return;
      }
      const answer = answers.get(userId) ?? 'none';
      if (answer === 'slow') await sleep(4000);
      if (answer === 'error') res.writeHead(500).end();
      else if (answer === 'none') res.writeHead(404).end();
      else res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
    })();
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    set: (userId: string, answer: StubAnswer) => answers.set(userId, answer),
    stop: () => {
      server.closeAllConnections();
      return new Promise<void>((ok) => server.close(() => ok()));
    },
  };
}
