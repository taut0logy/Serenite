import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK } from 'jose';

interface Signer {
  kid: string;
  privateKey: CryptoKey;
  jwk: JWK;
}

const newSigner = async (kid: string): Promise<Signer> => {
  const pair = await generateKeyPair('EdDSA');
  return {
    kid,
    privateKey: pair.privateKey,
    jwk: { ...(await exportJWK(pair.publicKey)), kid, alg: 'EdDSA', use: 'sig' },
  };
};

export const NOW = new Date('2026-12-07T18:00:00Z');
const seconds = (d: Date): number => Math.floor(d.getTime() / 1000);

export async function startGroupsKeyStub() {
  let signer = await newSigner('k1');
  let server: Server;
  let port = 0;
  const listen = async (): Promise<void> => {
    server = createServer((req, res) => {
      if (req.url !== '/jwks') return void res.writeHead(404).end();
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ keys: [signer.jwk] }));
    });
    await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
    port = (server.address() as AddressInfo).port;
  };
  await listen();

  const claims = (over: Record<string, unknown>): Record<string, unknown> => {
    const iat = seconds(NOW);
    return {
      iss: 'groups',
      aud: 'meet',
      sub: 'user-1',
      jti: randomUUID(),
      iat,
      exp: iat + 120,
      occ: 'occ-1',
      grp: 'grp-1',
      name: 'Ayesha',
      role: 'participant',
      waitingRoom: 'everyone',
      capacity: 8,
      starts: seconds(NOW),
      ends: seconds(NOW) + 3600,
      hosted: true,
      ...over,
    };
  };

  return {
    url: () => `http://127.0.0.1:${port}/jwks`,
    claims,
    mintJoinToken: (over: Record<string, unknown> = {}, signWith: Signer = signer) => {
      const body = Object.fromEntries(
        Object.entries(claims(over)).filter(([, v]) => v !== undefined),
      );
      return new SignJWT(body)
        .setProtectedHeader({ alg: 'EdDSA', kid: signWith.kid, typ: 'JWT' })
        .sign(signWith.privateKey);
    },
    untrustedSigner: () => newSigner('k1'),
    rotate: async () => {
      signer = await newSigner('k2');
      return signer;
    },
    stop: () => new Promise<void>((r) => server.close(() => r())),
    restart: listen,
  };
}

export type GroupsKeyStub = Awaited<ReturnType<typeof startGroupsKeyStub>>;
