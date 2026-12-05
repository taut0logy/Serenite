import type { BankRow } from '../parameter-set.js';

export const sleepRows: readonly BankRow[] = [
  ['sl_o1', 'Trouble falling asleep at night', 'onset', -0.6, 4],
  ['sl_o2', 'Lying awake for a long time before you can fall asleep', 'onset', -0.3, 4],
  ['sl_o3', 'Waking up multiple times during the night', 'maintenance', -0.2, 4],
  [
    'sl_o4',
    'Trouble getting back to sleep after waking up during the night',
    'maintenance',
    -0.1,
    4,
  ],
  [
    'sl_o5',
    'Waking up earlier than you want to and not being able to fall back asleep',
    'earlyWaking',
    0,
    4,
  ],
  ['sl_o6', 'Sleep that leaves you feeling unrefreshed', 'quality', -0.4, 4],
  ['sl_o7', 'A sense that your sleep is light or restless rather than deep', 'quality', -0.1, 4],
  ['sl_o8', 'Feeling sleepy or drowsy during the day', 'daytimeImpact', -0.5, 4],
  ['sl_o9', 'Needing to nap during the day to get through it', 'daytimeImpact', 0.1, 4],
  ['sl_o10', 'Trouble concentrating because of poor sleep', 'daytimeImpact', 0.2, 4],
  ['sl_o11', 'An irregular sleep schedule that shifts a lot from day to day', 'routine', -0.2, 4],
  ['sl_o12', 'Staying up much later than you planned to', 'routine', -0.3, 4],
  [
    'sl_o13',
    'Worrying about not being able to sleep before you even go to bed',
    'worryAboutSleep',
    0.1,
    4,
  ],
  [
    'sl_o14',
    'Feeling frustrated or distressed about your sleep problems',
    'worryAboutSleep',
    0.3,
    4,
  ],
  ['sl_o15', 'Waking up feeling physically tense rather than rested', 'physicalRest', 0.2, 4],
];
