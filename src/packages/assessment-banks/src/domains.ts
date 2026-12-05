export const DOMAINS = ['depression', 'anxiety', 'trauma', 'sleep', 'social', 'selfWorth'] as const;
export type Domain = (typeof DOMAINS)[number];

export const PRIORITIES = ['mood', 'worry', 'sleep', 'connection', 'selfCriticism'] as const;
export type Priority = (typeof PRIORITIES)[number];
