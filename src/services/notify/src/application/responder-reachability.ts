import type { ResponderReader, ResponderRow } from './crisis-ports.js';

export async function responderReachability(
  reader: ResponderReader,
): Promise<{ responders: ResponderRow[]; fewerThanTwo: boolean }> {
  const responders = await reader.list();
  return { responders, fewerThanTwo: responders.filter((r) => r.push || r.email).length < 2 };
}
