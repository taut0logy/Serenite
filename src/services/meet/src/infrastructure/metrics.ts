import { meter, zeroedCounter } from '@serenite/service-kit';
import type { Sfu, SfuStats } from '../application/ports.js';

const CACHE_MS = 15_000;

export function observeSfu(sfu: Sfu, now: () => number = Date.now): void {
  const m = meter();
  const workers = m.createObservableGauge('serenite.meet.workers', {
    description: 'Media workers',
  });
  const rooms = m.createObservableGauge('serenite.meet.rooms', { description: 'Open rooms' });
  const cpu = m.createObservableCounter('serenite.meet.worker_cpu', {
    unit: 's',
    description: 'Media worker CPU time',
  });
  const egress = m.createObservableCounter('serenite.meet.egress', {
    unit: 'By',
    description: 'Media bytes sent',
  });
  const lost = zeroedCounter('serenite.meet.rooms_lost', 'Rooms lost to a media worker failure', [
    {},
  ]);
  sfu.onRoomLost(() => lost.add(1));
  let cached: { at: number; stats: SfuStats } | undefined;
  m.addBatchObservableCallback(
    async (result) => {
      if (!cached || now() - cached.at >= CACHE_MS) {
        try {
          cached = { at: now(), stats: await sfu.stats() };
        } catch {
          return;
        }
      }
      const { stats } = cached;
      result.observe(workers, stats.workers);
      result.observe(rooms, stats.rooms);
      result.observe(cpu, stats.cpuMicros / 1e6);
      result.observe(egress, stats.egressBytes);
    },
    [workers, rooms, cpu, egress],
  );
}
