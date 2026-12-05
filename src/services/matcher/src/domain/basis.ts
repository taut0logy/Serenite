export interface Basis {
  assessmentId: string;
  vector: number[];
  band: string;
}

// A projection older than the assessment the join was based on cannot be its basis yet.
export const basisOnJoin = (
  latest: (Basis & { completedAt: Date }) | null,
  joined: { assessmentCompletedAt: Date },
): Basis | 'pending' =>
  latest && latest.completedAt >= joined.assessmentCompletedAt
    ? { assessmentId: latest.assessmentId, vector: latest.vector, band: latest.band }
    : 'pending';
