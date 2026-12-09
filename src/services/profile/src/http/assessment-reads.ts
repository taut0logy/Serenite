import {
  AppError,
  problemResponses,
  requireRole,
  requireUser,
  type ZodApp,
} from '@serenite/service-kit';
import { compareLatest } from '../application/compare-latest.js';
import { z } from 'zod';
import {
  facilitatorHistory,
  NotFacilitatedError,
  type FacilitatorHistoryDeps,
} from '../application/facilitator-history.js';
import { listAssessments } from '../application/list-assessments.js';
import { GroupsUnavailableError, type AssessmentReader, type Clock } from '../application/ports.js';
import { reassessmentStatus } from '../application/reassessment-status.js';
import {
  comparisonResponse,
  listQuery,
  listResponse,
  memberBandsResponse,
  reassessmentResponse,
} from './schemas.js';

export interface ReadDeps {
  reader: AssessmentReader;
  clock: Clock;
  history: Omit<FacilitatorHistoryDeps, 'reader' | 'clock'>;
}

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
        const items = await listAssessments(deps.reader, req.user!.userId);
        return {
          items: items.map((a) => ({ ...a, completedAt: a.completedAt.toISOString() })),
          nextCursor: null,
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
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireRole('facilitator', 'admin'));
    r.get(
      '/v1/profile/members/:userId/assessments',
      {
        schema: {
          security,
          params: z.object({ userId: z.string().min(1).max(200) }),
          response: { 200: memberBandsResponse, ...problemResponses(401, 403, 404, 503) },
        },
      },
      async (req) => {
        try {
          const rows = await facilitatorHistory(
            { ...deps.history, reader: deps.reader, clock: deps.clock },
            req.user!,
            req.params.userId,
            req.id,
          );
          return rows.map((r) => ({ ...r, completedAt: r.completedAt.toISOString() }));
        } catch (err) {
          if (err instanceof NotFacilitatedError) throw new AppError('assessment.not_found', 404);
          if (err instanceof GroupsUnavailableError) {
            throw new AppError('profile.groups_unavailable', 503);
          }
          throw err;
        }
      },
    );
    done();
  });
}
