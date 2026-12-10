export const memberProblemKind = (error: unknown): 'notFound' | 'unavailable' | 'loadFailed' => {
  const status = (error as { status?: number } | null)?.status;
  return status === 404 ? 'notFound' : status === 503 ? 'unavailable' : 'loadFailed';
};
