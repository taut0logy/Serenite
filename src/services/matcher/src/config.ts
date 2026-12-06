import { GROUP_VIABILITY_FLOOR } from '@serenite/assessment-banks';
import { z } from 'zod';

const positive = (fallback: number) => z.coerce.number().positive().default(fallback);

const schema = z.object({
  REMATCH_THETA_SHIFT: positive(0.75),
  REMATCH_MARGIN: positive(10),
  REMATCH_COOLDOWN_DAYS: positive(30),
  GROUP_VIABILITY_FLOOR: positive(GROUP_VIABILITY_FLOOR),
  FACILITATOR_GRACE_DAYS: positive(14),
  RISK_HOLD_DAYS: positive(7),
});

export const parseConfig = (env: NodeJS.ProcessEnv) => {
  const c = schema.parse(env);
  return {
    rematchThetaShift: c.REMATCH_THETA_SHIFT,
    rematchMargin: c.REMATCH_MARGIN,
    rematchCooldownDays: c.REMATCH_COOLDOWN_DAYS,
    groupViabilityFloor: c.GROUP_VIABILITY_FLOOR,
    facilitatorGraceDays: c.FACILITATOR_GRACE_DAYS,
    riskHoldDays: c.RISK_HOLD_DAYS,
  };
};

export type MatcherConfig = ReturnType<typeof parseConfig>;
