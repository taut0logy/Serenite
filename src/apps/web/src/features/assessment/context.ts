import type { ProfilePaths } from '@serenite/api-client';
import type { Session } from '@serenite/assessment-banks';
import { makeContext } from '@serenite/crypto';

export type SubmitAssessmentBody =
  ProfilePaths['/v1/profile/assessments']['post']['requestBody']['content']['application/json'];

export interface Pending {
  submissionKey: string;
  body: SubmitAssessmentBody;
}

export interface Draft {
  sittingId: string;
  session: Session;
  pending: Pending | null;
}

export const draftContext = (userId: string) => makeContext('assessment-draft', userId);
export const responsesContext = (userId: string, sittingId: string) =>
  makeContext('assessment-responses', userId, sittingId);
