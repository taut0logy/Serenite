export type AdminRuleCode =
  | 'admin.self_action'
  | 'admin.last_admin'
  | 'admin.not_suspended'
  | 'admin.already_verified'
  | 'admin.confirm_mismatch'
  | 'admin.invalid_until'
  | 'auth.user_not_found';

const STATUS: Partial<Record<AdminRuleCode, number>> = {
  'admin.confirm_mismatch': 422,
  'admin.invalid_until': 422,
  'auth.user_not_found': 404,
};

export class AdminRuleError extends Error {
  readonly status: number;
  constructor(readonly code: AdminRuleCode) {
    super(code);
    this.status = STATUS[code] ?? 409;
  }
}

export const assertNotSelf = (actorId: string, targetId: string): void => {
  if (actorId === targetId) throw new AdminRuleError('admin.self_action');
};

export const assertNotLastAdmin = (targetIsActiveAdmin: boolean, activeAdmins: number): void => {
  if (targetIsActiveAdmin && activeAdmins <= 1) throw new AdminRuleError('admin.last_admin');
};
