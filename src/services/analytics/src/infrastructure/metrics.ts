import { meter } from '@serenite/service-kit';

export function observeRollupAge(lastSuccess: () => Date, clock: () => Date): void {
  meter()
    .createObservableGauge('serenite.analytics.rollup_age', {
      unit: 's',
      description: 'Seconds since the last successful rollup',
    })
    .addCallback((result) => {
      result.observe((clock().getTime() - lastSuccess().getTime()) / 1000);
    });
}
