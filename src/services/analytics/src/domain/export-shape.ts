import { isoWeek } from './days.js';

export interface MemberFacts {
  pid: string;
  signupDay: string;
  assessments: Array<{ day: string; band: string }>;
  memberships: Array<{
    groupId: string;
    joinedDay: string;
    leftDay: string | null;
    leftReason: string | null;
    placement: string;
    policyVersion: string;
  }>;
  attendance: Array<{ groupId: string; day: string }>;
  rematch: Array<{ day: string; outcome: string }>;
}

export interface ExportHeader {
  kind: 'header';
  from: string;
  to: string;
  generatedAt: string;
  members: number;
  minCell: number;
}

export interface ExportMember {
  kind: 'member';
  id: string;
  signupWeek: string;
  assessments: Array<{ day: string; band: string }>;
  memberships: Array<{
    group: string;
    joined: string;
    left: string | null;
    leftReason: string | null;
    placement: string;
    policyVersion: string;
  }>;
  attendance: Array<{ group: string; day: string }>;
  rematch: Array<{ day: string; outcome: string }>;
}

export type ExportRef = (kind: 'member' | 'group', id: string) => string;

export const toExportMember = (f: MemberFacts, ref: ExportRef): ExportMember => ({
  kind: 'member',
  id: ref('member', f.pid),
  signupWeek: isoWeek(f.signupDay),
  assessments: f.assessments.map((a) => ({ day: a.day, band: a.band })),
  memberships: f.memberships.map((m) => ({
    group: ref('group', m.groupId),
    joined: m.joinedDay,
    left: m.leftDay,
    leftReason: m.leftReason,
    placement: m.placement,
    policyVersion: m.policyVersion,
  })),
  attendance: f.attendance.map((a) => ({ group: ref('group', a.groupId), day: a.day })),
  rematch: f.rematch.map((r) => ({ day: r.day, outcome: r.outcome })),
});
