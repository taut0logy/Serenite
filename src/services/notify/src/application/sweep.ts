import type { TaskStore } from './ports.js';

const DAY = 86_400_000;

export const sweep = (tasks: TaskStore, now: Date): Promise<void> =>
  tasks.deleteOlder({
    notificationsBefore: new Date(now.getTime() - 90 * DAY),
    tasksFinishedBefore: new Date(now.getTime() - 14 * DAY),
  });
