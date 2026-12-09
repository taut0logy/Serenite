import type { GroupDeps } from './ports.js';

export const facilitates = (
  deps: Pick<GroupDeps, 'memberships'>,
  facilitatorId: string,
  memberId: string,
): Promise<boolean> => deps.memberships.facilitates(facilitatorId, memberId);
