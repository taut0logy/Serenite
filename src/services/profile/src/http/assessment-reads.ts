import { AppError, problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { compareLatest } from '../application/compare-latest.js';
import { listAssessments } from '../application/list-assessments.js';
import type { AssessmentReader, Clock } from '../application/ports.js';
import { reassessmentStatus } from '../application/reassessment-status.js';
import { comparisonResponse, listQuery, listResponse, reassessmentResponse } from './schemas.js';

export interface ReadDeps {
  reader: AssessmentReader;
  clock: Clock;
}

const encodeCursor = (seq: number): string => Buffer.from(String(seq)).toString('base64url');
const decodeCursor = (cursor: string): number => {
  const text = Buffer.from(cursor, 'base64url').toString();
  const seq = Number(text);
  if (!/^[1-9]\d{0,9}$/.test(text) || seq > 2 ** 31 - 1)
    throw new AppError('request.bad_cursor', 400);
  return seq;
};

const security = [{ bearer: [] }];

export function registerAssessmentReads(app: ZodApp, deps: ReadDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      '/v1/profile/assessments',
      {
        schema: {
          security,
          querystring: listQuery,
          response: { 200: listResponse, ...problemResponses(400, 401) },
        },
      },
      async (req) => {
        const { limit, cursor } = req.query;
        const page = await listAssessments(
          deps.reader,
          req.user!.userId,
          limit,
          cursor ? decodeCursor(cursor) : undefined,
        );
        return {
          items: page.items.map((a) => ({ ...a, completedAt: a.completedAt.toISOString() })),
          nextCursor: page.nextSeq === null ? null : encodeCursor(page.nextSeq),
        };
      },
    );
    r.get(
      '/v1/profile/comparison',
      { schema: { security, response: { 200: comparisonResponse, ...problemResponses(401) } } },
      async (req) => ({ domains: await compareLatest(deps.reader, req.user!.userId) }),
    );
    r.get(
      '/v1/profile/reassessment',
      { schema: { security, response: { 200: reassessmentResponse, ...problemResponses(401) } } },
      async (req) => {
        const s = await reassessmentStatus(deps, req.user!.userId);
        return {
          ...s,
          lastCompletedAt: s.lastCompletedAt?.toISOString() ?? null,
          dueAt: s.dueAt?.toISOString() ?? null,
        };
      },
    );
    done();
  });
}
