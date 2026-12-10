export const AUDIENCES = ['everyone', 'members', 'facilitators', 'responders'] as const;
export const CHANNELS = ['in_app', 'email'] as const;

export type Audience = (typeof AUDIENCES)[number];
export type Channel = (typeof CHANNELS)[number];

export interface Draft {
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  audience: Audience;
  channels: Channel[];
  service: boolean;
  sendAt: string;
}

export const TITLE_MAX = 120;
export const BODY_MAX = 2000;

export const blankDraft = (): Draft => ({
  titleEn: '',
  titleBn: '',
  bodyEn: '',
  bodyBn: '',
  audience: 'members',
  channels: ['in_app'],
  service: false,
  sendAt: '',
});

export type Issue = 'titleEn' | 'titleBn' | 'bodyEn' | 'bodyBn' | 'tooLong' | 'channels' | 'sendAt';

export function draftIssues(draft: Draft, now = new Date()): Issue[] {
  const issues: Issue[] = [];
  const text = [
    ['titleEn', draft.titleEn, TITLE_MAX],
    ['titleBn', draft.titleBn, TITLE_MAX],
    ['bodyEn', draft.bodyEn, BODY_MAX],
    ['bodyBn', draft.bodyBn, BODY_MAX],
  ] as const;
  for (const [name, value, max] of text) {
    if (!value.trim()) issues.push(name);
    else if (value.trim().length > max && !issues.includes('tooLong')) issues.push('tooLong');
  }
  if (draft.channels.length === 0) issues.push('channels');
  if (draft.sendAt && !(new Date(draft.sendAt).getTime() > now.getTime())) issues.push('sendAt');
  return issues;
}

export const toBody = (draft: Draft, reason: string) => ({
  title: { en: draft.titleEn.trim(), bn: draft.titleBn.trim() },
  body: { en: draft.bodyEn.trim(), bn: draft.bodyBn.trim() },
  audience: draft.audience,
  channels: draft.channels,
  service: draft.service,
  ...(draft.sendAt && { sendAt: new Date(draft.sendAt).toISOString() }),
  reason,
});
