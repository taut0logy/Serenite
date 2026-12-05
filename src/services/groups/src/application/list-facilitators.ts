import { displayName } from '../domain/display-name.js';
import type { UserDirectory } from './ports.js';

export const listFacilitators = async (directory: UserDirectory) =>
  (await directory.facilitators()).map((f) => ({ userId: f.userId, name: displayName(f.name) }));
