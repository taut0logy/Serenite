export const VOICES = ['male', 'female'] as const;
export type Voice = (typeof VOICES)[number];
