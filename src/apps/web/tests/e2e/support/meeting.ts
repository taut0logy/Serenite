import { expect, type Browser, type Page } from '@playwright/test';
import { query, sql } from './db';
import { signIn } from './flows';
import { newAdmin, openSession } from './group-admin';

declare global {
  interface Window {
    __pcs: RTCPeerConnection[];
  }
}

export const capturePeerConnections = () => {
  window.__pcs = [];
  const Native = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends Native {
    constructor(...args: ConstructorParameters<typeof Native>) {
      super(...args);
      window.__pcs.push(this);
    }
  };
};

const denyMedia = () => {
  navigator.mediaDevices.getUserMedia = () =>
    Promise.reject(new DOMException('denied', 'NotAllowedError'));
};

const opened: Browser[] = [];
const CHANNEL = process.env['PW_CHANNEL'];
const FAKE_MEDIA = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];

// Each peer gets its own browser: peers in one browser share the fake camera and steal it from each other.
export const closeOpened = () => Promise.all(opened.splice(0).map((b) => b.close()));

export async function enterAs(
  browser: Browser,
  baseURL: string | undefined,
  email: string,
  next: string,
  { deny = false }: { deny?: boolean } = {},
) {
  const own = await browser
    .browserType()
    .launch({ args: FAKE_MEDIA, ...(CHANNEL && { channel: CHANNEL }) });
  opened.push(own);
  const context = await own.newContext({ ...(baseURL && { baseURL }) });
  await context.addInitScript(capturePeerConnections);
  if (deny) await context.addInitScript(denyMedia);
  const page = await context.newPage();
  await signIn(page, email, next);
  await page.waitForURL((url) => url.pathname + url.search === next);
  return page;
}

// Members need a latest assessment for the groups eligibility check.
export const withAssessment = (email: string, escalated = false) => {
  const id = query('auth', `select id from "user" where email = '${email}'`);
  sql(
    'profile',
    `insert into assessment (id, user_id, sitting_id, seq, parameter_set_id, completed_at, thetas,
       phq9_raw, gad7_raw, pcptsd5_raw, phq9_item9, overall_severity, risk_flag, risk_escalated,
       trauma_exposed, priorities, quality_flagged, responses)
     values (gen_random_uuid(), '${id}', gen_random_uuid(), 1, 'e2e', now(), '{}', 3, 3, null, 0,
       'MILD', false, ${escalated}, false, '[]', false, '')`,
  );
};

export const sessionPath = (groupId: string, occurrenceId: string) =>
  `/groups/${groupId}/sessions/${occurrenceId}`;

export const inbound = (page: Page) =>
  page.evaluate(async () => {
    const bytes = { audio: 0, video: 0 };
    for (const pc of window.__pcs.filter((p) => p.connectionState !== 'closed'))
      (await pc.getStats()).forEach(
        (report: { type: string; kind?: string; bytesReceived?: number }) => {
          if (report.type === 'inbound-rtp' && (report.kind === 'audio' || report.kind === 'video'))
            bytes[report.kind] += report.bytesReceived ?? 0;
        },
      );
    return bytes;
  });

export async function receivesMedia(page: Page) {
  await expect.poll(async () => (await inbound(page)).audio).toBeGreaterThan(0);
  await expect.poll(async () => (await inbound(page)).video).toBeGreaterThan(0);
  const before = await inbound(page);
  await expect
    .poll(async () => {
      const now = await inbound(page);
      return now.audio > before.audio && now.video > before.video;
    })
    .toBe(true);
}

// Joins from the lobby and returns once the page left it.
export const pressJoin = (page: Page) =>
  page.getByRole('button', { name: 'Join', exact: true }).click();

export async function removeOtherPeer(page: Page, occurrenceId: string) {
  await page.evaluate(async (occurrence) => {
    const pass = sessionStorage.getItem(`meet.pass.${occurrence}`);
    const socket = new WebSocket(`ws://${location.host}/v1/meet/ws`);
    const replies = new Map<number, (data: { ok: boolean; data?: unknown }) => void>();
    socket.onmessage = (event: MessageEvent<string>) => {
      const message = JSON.parse(event.data) as { id?: number; ok?: boolean; data?: unknown };
      if (message.id !== undefined)
        replies.get(message.id)?.({ ok: !!message.ok, data: message.data });
    };
    await new Promise((resolve) => (socket.onopen = resolve));
    const call = (id: number, method: string, data: object) =>
      new Promise<{ ok: boolean; data?: unknown }>((resolve) => {
        replies.set(id, resolve);
        socket.send(JSON.stringify({ id, method, data }));
      });
    const hello = await call(1, 'hello', { sessionPass: pass });
    const peers = (hello.data as { snapshot: { peers: { id: string; role: string }[] } }).snapshot
      .peers;
    const target = peers.find((p) => p.role === 'participant')!;
    const removed = await call(2, 'remove', { peerId: target.id });
    if (!removed.ok) throw new Error('remove refused');
  }, occurrenceId);
}

export async function setup(browser: Browser, baseURL: string | undefined, escalated = false) {
  const admin = await newAdmin(browser, baseURL);
  const session = await openSession(browser, baseURL, admin.page, { capacity: 3 });
  const member = session.members[0]!;
  for (const email of session.members) withAssessment(email, escalated && email === member);
  return {
    ...session,
    member,
    facilitator: session.facilitator!,
    path: sessionPath(session.groupId, session.occurrenceId),
  };
}

export const inRoom = (page: Page) => page.getByRole('button', { name: 'Leave', exact: true });
export const waitingTitle = (page: Page) =>
  page.getByRole('heading', { name: 'Waiting for the facilitator' });

export async function facilitatorJoins(
  browser: Browser,
  baseURL: string | undefined,
  email: string,
  path: string,
) {
  const page = await enterAs(browser, baseURL, email, path);
  await pressJoin(page);
  await expect(inRoom(page)).toBeVisible();
  return page;
}

export async function memberKnocks(
  browser: Browser,
  baseURL: string | undefined,
  email: string,
  path: string,
) {
  const page = await enterAs(browser, baseURL, email, path);
  await pressJoin(page);
  await expect(waitingTitle(page)).toBeVisible();
  return page;
}

export const admit = (facilitator: Page) =>
  facilitator.getByRole('button', { name: /^Admit / }).click();

export async function bothInRoom(browser: Browser, baseURL: string | undefined) {
  const s = await setup(browser, baseURL);
  const facilitator = await facilitatorJoins(browser, baseURL, s.facilitator, s.path);
  const member = await memberKnocks(browser, baseURL, s.member, s.path);
  await admit(facilitator);
  await expect(inRoom(member)).toBeVisible();
  return { s, facilitator, member };
}
