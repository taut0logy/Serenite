import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { STATUS_CODES } from 'node:http';
import swagger from '@fastify/swagger';
import { problemSchema } from '@serenite/contracts';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';
import type { ZodApp } from './server.js';

// Swagger only sees routes added from plugins registered after this call.
export function registerOpenApi(app: ZodApp, info: { title: string; version: string }): void {
  void app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info,
      components: {
        securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      },
    },
    transform: jsonSchemaTransform,
  });
}

export async function writeOpenApi(app: ZodApp, path: string): Promise<void> {
  await app.ready();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(app.swagger(), null, 2));
}

export const problemResponses = (...statuses: number[]) =>
  Object.fromEntries(
    statuses.map((status) => [
      status,
      {
        description: STATUS_CODES[status] ?? 'Error',
        content: { 'application/problem+json': { schema: problemSchema } },
      },
    ]),
  );
