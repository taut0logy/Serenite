import type { BankRow } from '../parameter-set.js';

export const TRAUMA_EXPOSURE_GATE =
  'Have you ever experienced or witnessed an event that involved actual or threatened death, serious injury, or sexual violence, including a close call?';

export const traumaRows: readonly BankRow[] = [
  [
    'pt_a1',
    'Had nightmares about the event, or thought about it when you did not want to',
    'intrusion',
    -0.3,
    2,
    'PCPTSD5',
  ],
  [
    'pt_a2',
    'Tried hard not to think about the event, or avoided situations that reminded you of it',
    'avoidance',
    -0.1,
    2,
    'PCPTSD5',
  ],
  [
    'pt_a3',
    'Been constantly on guard, watchful, or easily startled',
    'hyperarousal',
    0.1,
    2,
    'PCPTSD5',
  ],
  [
    'pt_a4',
    'Felt numb or detached from people, activities, or your surroundings',
    'numbing',
    0.2,
    2,
    'PCPTSD5',
  ],
  [
    'pt_a5',
    'Felt guilty or unable to stop blaming yourself or others for the event',
    'negativeCognition',
    0.4,
    2,
    'PCPTSD5',
  ],
  [
    'tr_o1',
    'Had sudden vivid memories of the event come back to you unexpectedly',
    'intrusion',
    -0.2,
    2,
  ],
  ['tr_o2', 'Felt intense distress when something reminded you of the event', 'intrusion', 0, 2],
  ['tr_o3', 'Avoided talking about the event even when it came up', 'avoidance', 0.1, 2],
  ['tr_o4', 'Stayed away from places that reminded you of what happened', 'avoidance', -0.1, 2],
  [
    'tr_o5',
    'Had trouble falling asleep because your mind kept replaying the event',
    'hyperarousal',
    0.2,
    2,
  ],
  [
    'tr_o6',
    'Felt jumpy or easily startled by ordinary sounds or movements',
    'hyperarousal',
    -0.3,
    2,
  ],
  ['tr_o7', 'Felt disconnected from people who are close to you', 'numbing', 0.3, 2],
  ['tr_o8', 'Found it hard to feel positive emotions since the event', 'numbing', 0.4, 2],
  [
    'tr_o9',
    'Believed the world is far more dangerous than you used to think',
    'negativeCognition',
    0.5,
    2,
  ],
  [
    'tr_o10',
    'Blamed yourself for something that happened that was not fully your fault',
    'negativeCognition',
    0.6,
    2,
  ],
];
