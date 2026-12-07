import type { MeetingState } from './meeting-reducer';
import type { LocalMedia } from './use-local-media';

export type Latest = { state: MeetingState; local: LocalMedia };

export type MediaEvents = { ready: () => void; failed: () => void };
