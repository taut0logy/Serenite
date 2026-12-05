import type { ProfilePaths } from '@serenite/api-client';
import type { Session } from '@serenite/assessment-banks';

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

export const draftContext = (userId: string) => `assessment-draft:${userId}`;
export const responsesContext = (userId: string, sittingId: string) =>
  `assessment-responses:${userId}:${sittingId}`;
