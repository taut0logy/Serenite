// Overlapping loads can answer out of order; only a response newer than the last one applied counts.
export function latestOnly() {
  let issued = 0;
  let applied = 0;
  return {
    start: () => ++issued,
    accept(ticket: number): boolean {
      if (ticket < applied) return false;
      applied = ticket;
      return true;
    },
  };
}
