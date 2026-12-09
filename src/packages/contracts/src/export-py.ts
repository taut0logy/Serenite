import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { ContactAlerted, RiskFlagged } from './assistant-events.js';
import { SupportClosed } from './groups-events.js';
import { DeliverMessage } from './notify-internal.js';
import { DiaryEntrySaved } from './diary-events.js';
import { UserDeleted, SessionRevoked } from './auth-events.js';
import { ROLES } from './http.js';
import { SERVICE_POLICY } from './permissions.js';
import { STREAMS } from './streams.js';

const crisis = JSON.parse(
  readFileSync(new URL('../../crisis/src/resources.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

const sort = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sort)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([k, x]) => [k, sort(x)]),
        )
      : v;

const events = Object.fromEntries(
  [DiaryEntrySaved, RiskFlagged, ContactAlerted, SupportClosed, UserDeleted, SessionRevoked].map(
    (e) => [e.type, z.toJSONSchema(e.envelope)],
  ),
);

const { region, verifiedOn, resources, riskPatterns } = crisis;
const out = {
  events,
  policy: SERVICE_POLICY.diary,
  policies: { assistant: SERVICE_POLICY.assistant },
  streams: Object.fromEntries(
    STREAMS.filter((s) => ['AUTH', 'DIARY', 'GROUPS', 'ASSISTANT'].includes(s.name)).map((s) => [
      s.name,
      s,
    ]),
  ),
  roles: ROLES,
  messages: { DeliverMessage: z.toJSONSchema(DeliverMessage) },
  crisis: { region, verifiedOn, resources, riskPatterns },
};
process.stdout.write(`${JSON.stringify(sort(out), null, 2)}\n`);
