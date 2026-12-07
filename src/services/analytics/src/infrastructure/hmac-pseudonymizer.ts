import { createHmac } from 'node:crypto';
import type { Pseudonymize } from '../application/ports.js';

export const createHmacPseudonymizer = (key: Buffer): Pseudonymize => {
  const mac = (input: string): string =>
    createHmac('sha256', key).update(input).digest('base64url');
  return {
    user: (userId) => mac(`user:${userId}`),
    ref: (kind, id) => mac(`${kind}:${id}`),
  };
};
