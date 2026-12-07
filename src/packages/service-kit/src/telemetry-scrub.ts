const DROPPED = new Set([
  'url.full',
  'url.query',
  'url.path',
  'http.url',
  'http.target',
  'db.statement',
  'db.query.text',
  'enduser.id',
  'user.id',
  'client.address',
  'net.peer.ip',
  'network.peer.address',
  'user_agent.original',
]);
const DROPPED_PREFIXES = ['http.request.header.', 'http.response.header.'];

const isDropped = (key: string): boolean =>
  DROPPED.has(key) || DROPPED_PREFIXES.some((p) => key.startsWith(p));

interface EndedSpan {
  attributes: Record<string, unknown>;
  status: { code: number; message?: string };
  events: { attributes?: Record<string, unknown> }[];
}

export const scrubSpan = (span: EndedSpan): void => {
  for (const key of Object.keys(span.attributes)) if (isDropped(key)) delete span.attributes[key];
  // Driver and handler error text can echo row values.
  span.status = { code: span.status.code };
  for (const e of span.events) {
    delete e.attributes?.['exception.message'];
    delete e.attributes?.['exception.stacktrace'];
  }
};

export const scrubProcessor = {
  onStart: (): void => undefined,
  onEnd: scrubSpan,
  forceFlush: (): Promise<void> => Promise.resolve(),
  shutdown: (): Promise<void> => Promise.resolve(),
};
