import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface StubRequest {
  path: string;
  headers: IncomingHttpHeaders;
  bytes: number;
}

// A plain-HTTP push service: answers are taken from the queue, then 201.
export async function startPushStub(): Promise<{
  origin: string;
  host: string;
  requests: StubRequest[];
  answers: number[];
  stop(): Promise<void>;
}> {
  const requests: StubRequest[] = [];
  const answers: number[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      requests.push({
        path: req.url ?? '',
        headers: req.headers,
        bytes: Buffer.concat(chunks).length,
      });
      res.writeHead(answers.shift() ?? 201).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    host: '127.0.0.1',
    requests,
    answers,
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
