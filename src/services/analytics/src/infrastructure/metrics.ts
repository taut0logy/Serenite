import { meter } from '@serenite/service-kit';

export function observeRollupAge(lastSuccess: () => Date | null, clock: () => Date): void {
  meter()
    .createObservableGauge('serenite.analytics.rollup_age', {
      unit: 's',
      description: 'Seconds since the last successful rollup',
    })
    .addCallback((result) => {
      const at = lastSuccess();
      if (at) result.observe((clock().getTime() - at.getTime()) / 1000);
    });
}
