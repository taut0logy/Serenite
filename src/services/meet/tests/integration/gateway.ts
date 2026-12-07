import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createLogger, createService, type ServiceApp } from '@serenite/service-kit';
import type { MeetDeps } from '../../src/application/deps.js';
import { watchRoomLoss } from '../../src/application/end-meeting.js';
import { createKeyedLock } from '../../src/application/keyed-lock.js';
import { createRoomRegistry } from '../../src/application/room-registry.js';
import { registerSignaling } from '../../src/http/ws-gateway.js';
import { createJtiLedger } from '../../src/infrastructure/jti-ledger.js';
import { createJwksJoinTokenVerifier } from '../../src/infrastructure/jwks-join-token-verifier.js';
import { createAttendanceStore } from '../../src/infrastructure/prisma-attendance-store.js';
import { createMeetingStore } from '../../src/infrastructure/prisma-meeting-store.js';
import { createSessionPasses } from '../../src/infrastructure/session-pass.js';
import { FakeSfu } from '../support/fake-sfu.js';
import { NOW, type GroupsKeyStub } from './groups-key-stub.js';
import type { startMeetDb } from './harness.js';
import { openClient, type WsClient } from './ws-client.js';

export async function startGateway(
  stub: GroupsKeyStub,
  h: Awaited<ReturnType<typeof startMeetDb>>,
) {
  const clock = () => NOW;
  const logger = createLogger({ service: 'meet-test', level: 'error' });
  const app: ServiceApp = await createService({
    name: 'meet-test',
    publicPort: 0,
    internalPort: 0,
    logger,
  });
  const sfu = new FakeSfu();
  const deps: MeetDeps = {
    verifier: createJwksJoinTokenVerifier({ jwksUrl: stub.url(), clock, cooldownMs: 0 }),
    ledger: createJtiLedger(h.db),
    passes: createSessionPasses(new Uint8Array(32).fill(7), clock),
    meetings: createMeetingStore(h.db),
    attendance: createAttendanceStore(h.db),
    registry: createRoomRegistry(sfu, 'viewport'),
    locks: createKeyedLock(),
    timers: {
      after: (ms, fn) => {
        const t = setTimeout(fn, ms);
        t.unref();
        return () => clearTimeout(t);
      },
    },
    clock,
    newId: randomUUID,
    iceServers: () => [{ urls: ['stun:127.0.0.1:3478'] }],
    graceMs: 30_000,
    endWarningMs: 300_000,
    facilitatorAbsenceMs: 120_000,
    log: () => undefined,
  };
  watchRoomLoss(deps, sfu);
  await registerSignaling(app.public, deps, { helloTimeoutMs: 400 });
  await app.start();
  const port = (app.public.server.address() as AddressInfo).port;
  const clients: WsClient[] = [];
  const open = async (over: Record<string, unknown>, premintedToken?: string) => {
    const c = await openClient(`ws://127.0.0.1:${port}/v1/meet/ws`);
    clients.push(c);
    const reply = await c.request('hello', {
      joinToken: premintedToken ?? (await stub.mintJoinToken(over)),
    });
    return { c, reply };
  };
  const resume = async (sessionPass: string) => {
    const c = await openClient(`ws://127.0.0.1:${port}/v1/meet/ws`);
    clients.push(c);
    return { c, reply: await c.request('hello', { sessionPass }) };
  };
  const stop = async () => {
    for (const c of clients) c.socket.close();
    await app.stop();
  };
  return { deps, open, resume, stop };
}
