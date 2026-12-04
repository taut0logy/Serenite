import pino from 'pino';

export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  '*.password',
  '*.token',
  '*.encryptedData',
  '*.responses',
  '*.content',
  '*.plaintext',
  '*.thetas',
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
