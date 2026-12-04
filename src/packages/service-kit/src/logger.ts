import pino from 'pino';

const KEYS = ['password', 'token', 'encryptedData', 'responses', 'content', 'plaintext', 'thetas'];

// pino wildcards match one level, so cover top level plus depths one to three.
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  ...KEYS.flatMap((k) => [k, `*.${k}`, `*.*.${k}`, `*.*.*.${k}`]),
];

export function createLogger(opts: {
  service: string;
  level?: string;
  destination?: pino.DestinationStream;
}): pino.Logger {
  return pino(
    {
      name: opts.service,
      level: opts.level ?? process.env.LOG_LEVEL ?? 'info',
      redact: { paths: REDACT_PATHS, censor: '[redacted]' },
    },
    opts.destination,
  );
}
