import {
  GroupChanged,
  MembershipJoined,
  MembershipLeft,
  SupportClaimed,
  SupportClosed,
  SupportOpened,
  UserDeleted,
  UserRegistered,
  UserRestored,
  UserRolesChanged,
  UserSuspended,
  UserUpdated,
} from '@serenite/contracts';
import { projectGroup, projectJoined, projectLeft } from '../application/project-membership.js';
import { projectSupport } from '../application/project-support.js';
import { projectRoles, projectSuspended, projectUser } from '../application/project-user.js';
import { purgeUser } from '../application/purge-user.js';
import { consumerRow, type ConsumerRow } from './consumers.js';
import { createProjectionStore } from './prisma-projection-store.js';
import { createUserPurge } from './prisma-user-purge.js';

export const projectionHandlers = (): ConsumerRow[] => [
  consumerRow('notify-user-registered', UserRegistered, (e, tx) =>
    projectUser(createProjectionStore(tx), e.data, e.aggregateVersion),
  ),
  consumerRow('notify-user-updated', UserUpdated, (e, tx) =>
    projectUser(createProjectionStore(tx), e.data, e.aggregateVersion),
  ),
  consumerRow('notify-roles-changed', UserRolesChanged, (e, tx) =>
    projectRoles(createProjectionStore(tx), e.data.userId, e.data.roles, e.aggregateVersion),
  ),
  consumerRow('notify-user-suspended', UserSuspended, (e, tx) =>
    projectSuspended(createProjectionStore(tx), e.data.userId, true, e.aggregateVersion),
  ),
  consumerRow('notify-user-restored', UserRestored, (e, tx) =>
    projectSuspended(createProjectionStore(tx), e.data.userId, false, e.aggregateVersion),
  ),
  consumerRow('notify-user-deleted', UserDeleted, (e, tx) =>
    purgeUser({ purge: createUserPurge(tx) }, e.data.userId),
  ),
  consumerRow('notify-member-joined', MembershipJoined, (e, tx) =>
    projectJoined(createProjectionStore(tx), e.data.groupId, e.data.userId, e.aggregateVersion),
  ),
  consumerRow('notify-member-left', MembershipLeft, (e, tx) =>
    projectLeft(createProjectionStore(tx), e.data.groupId, e.data.userId, e.aggregateVersion),
  ),
  consumerRow('notify-group-changed', GroupChanged, (e, tx) =>
    projectGroup(createProjectionStore(tx), e.data, e.aggregateVersion),
  ),
  consumerRow('notify-support-opened', SupportOpened, (e, tx) =>
    projectSupport(createProjectionStore(tx), { ...e.data, status: 'open' }, e.aggregateVersion),
  ),
  consumerRow('notify-support-claimed', SupportClaimed, (e, tx) =>
    projectSupport(
      createProjectionStore(tx),
      { ...e.data, status: 'claimed', holderId: e.data.responderId },
      e.aggregateVersion,
    ),
  ),
  consumerRow('notify-support-closed', SupportClosed, (e, tx) =>
    projectSupport(createProjectionStore(tx), { ...e.data, status: 'closed' }, e.aggregateVersion),
  ),
];
