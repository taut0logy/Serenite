import { parseArgs } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { resetRateLimits } from '../e2e/support/db';
import { createUser, signIn } from '../e2e/support/flows';
import { groupsDb, newAdmin, openSession, userIdOf } from '../e2e/support/group-admin';
import {
  admit,
  capturePeerConnections,
  inRoom,
  inbound,
  pressJoin,
  sessionPath,
  withAssessment,
} from '../e2e/support/meeting';

const { values } = parseArgs({
  options: {
    participants: { type: 'string', default: '12' },
    viewport: { type: 'string', default: '1440' },
    seconds: { type: 'string', default: '60' },
    mode: { type: 'string', default: process.env['MEET_SUBSCRIBE'] ?? 'viewport' },
  },
  args: process.argv.slice(2).filter((a) => a !== '--'),
});
const participants = Number(values.participants);
const seconds = Number(values.seconds);
const width = Number(values.viewport);
const viewport = { width, height: width === 360 ? 740 : 900 };
const baseURL = process.env['LOAD_BASE_URL'] ?? 'http://127.0.0.1:8081';
const statsUrl = process.env['MEET_STATS_URL'] ?? 'http://127.0.0.1:4061/internal/stats';
const patient = expect.configure({ timeout: 30_000 });
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const stats = async () =>
  (await (await fetch(statsUrl)).json()) as { egressBytes: number; cpuMicros: number };

const channel = process.env['PW_CHANNEL'];
const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  ...(channel && { channel }),
});

try {
  const admin = await newAdmin(browser, baseURL);
  const capacity = Math.min(12, Math.max(3, participants + 1));
  const session = await openSession(browser, baseURL, admin.page, { capacity });
  await admin.page.context().close();
  const members = [...session.members];
  while (members.length < participants) {
    const email = await createUser(browser, baseURL, 'gm');
    groupsDb(
      `insert into membership (id, group_id, user_id, joined_at)
       values (gen_random_uuid(), '${session.groupId}', '${userIdOf(email)}', now())`,
    );
    members.push(email);
  }
  for (const email of members) withAssessment(email);

  const path = sessionPath(session.groupId, session.occurrenceId);
  const enter = async (email: string) => {
    const context = await browser.newContext({ baseURL, viewport });
    await context.addInitScript(capturePeerConnections);
    const page = await context.newPage();
    resetRateLimits();
    await signIn(page, email, path);
    await page.waitForURL((url) => url.pathname === path);
    await pressJoin(page);
    return page;
  };

  const facilitator = await enter(session.facilitator!);
  await patient(inRoom(facilitator)).toBeVisible();
  const pages = [];
  for (const email of members.slice(0, participants)) {
    const page = await enter(email);
    await admit(facilitator);
    await patient(inRoom(page)).toBeVisible();
    pages.push(page);
  }

  await pause(10_000);
  const start = await stats();
  await pause(seconds * 1000);
  const end = await stats();
  const received = await inbound(pages.at(-1)!);
  if (!received.video) console.error('warning: the last participant received no video');

  const egressMbps = ((end.egressBytes - start.egressBytes) * 8) / seconds / 1e6;
  const round = (n: number) => Math.round(n * 100) / 100;
  console.log(
    JSON.stringify({
      mode: values.mode,
      viewport: width,
      participants,
      egressMbps: round(egressMbps),
      perPeerMbps: round(egressMbps / (participants + 1)),
      workerCpuPercent: round(((end.cpuMicros - start.cpuMicros) / (seconds * 1e6)) * 100),
    }),
  );
} finally {
  await browser.close();
}
