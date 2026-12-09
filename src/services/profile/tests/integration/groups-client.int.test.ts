import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createLogger } from '@serenite/service-kit';
import { generateKeyPair } from 'jose';
import { createFacilitatesClient } from '../../src/infrastructure/groups-facilitates-client.js';
import { GroupsUnavailableError } from '../../src/application/ports.js';

let server: Server;
let client: ReturnType<typeof createFacilitatesClient>;
const seen: Array<{ url: string; auth: string }> = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    seen.push({ url: req.url ?? '', auth: req.headers.authorization ?? '' });
    const member = req.url?.split('/').pop();
    res.statusCode = member === 'yes' ? 204 : member === 'no' ? 404 : 500;
    res.end();
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { privateKey } = await generateKeyPair('EdDSA');
  client = createFacilitatesClient({
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    privateKey,
    kid: 'k',
    log: createLogger({ service: 'profile', level: 'silent' }),
  });
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

test('204 is true, 404 false, anything else is unavailable; a service token is sent', async () => {
  expect(await client.facilitates('f', 'yes')).toBe(true);
  expect(await client.facilitates('f', 'no')).toBe(false);
  await expect(client.facilitates('f', 'boom')).rejects.toBeInstanceOf(GroupsUnavailableError);
  expect(seen[0]).toMatchObject({ url: '/internal/facilitates/f/yes' });
  expect(seen[0]!.auth).toMatch(/^Bearer \S+\.\S+\.\S+$/);
});
