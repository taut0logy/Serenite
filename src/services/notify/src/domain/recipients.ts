export interface Member {
  userId: string;
  role: 'member' | 'facilitator';
}

export const sessionRecipients = (members: Member[], paused: Set<string>): string[] => [
  ...new Set(
    members.filter((m) => m.role === 'facilitator' || !paused.has(m.userId)).map((m) => m.userId),
  ),
];

export const staffRecipients = (responders: string[], admins: string[]): string[] => [
  ...new Set(responders.length > 0 ? responders : admins),
];
