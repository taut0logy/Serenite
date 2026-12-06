import { describe, expect, test } from 'vitest';
import { layerForWidth, planConsumers } from '../../src/domain/consumer-plan.js';

const producers = [
  { producerId: 'me-a', peerId: 'me', kind: 'audio' as const, source: 'mic' as const },
  { producerId: 'me-v', peerId: 'me', kind: 'video' as const, source: 'cam' as const },
  { producerId: 'a-a', peerId: 'a', kind: 'audio' as const, source: 'mic' as const },
  { producerId: 'a-v', peerId: 'a', kind: 'video' as const, source: 'cam' as const },
  { producerId: 'b-a', peerId: 'b', kind: 'audio' as const, source: 'mic' as const },
  { producerId: 'b-v', peerId: 'b', kind: 'video' as const, source: 'cam' as const },
  { producerId: 'c-v', peerId: 'c', kind: 'video' as const, source: 'cam' as const },
  { producerId: 'c-s', peerId: 'c', kind: 'video' as const, source: 'screen' as const },
];
const base = {
  ownPeerId: 'me',
  producers,
  viewport: { visible: [], pinned: [] },
  dominantPeerId: null,
  mode: 'viewport' as const,
};

describe('layerForWidth', () => {
  test('thresholds', () => {
    expect([0, 319, 320, 639, 640, 1200].map(layerForWidth)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('planConsumers', () => {
  test('all audio of others is consumed; own producers never', () => {
    const plan = planConsumers(base);
    expect([...plan.audio].sort()).toEqual(['a-a', 'b-a']);
    expect(plan.video.has('me-v')).toBe(false);
  });

  test('visible tiles get the layer for their width; pinned and dominant get layer 2; screen shares always', () => {
    const plan = planConsumers({
      ...base,
      viewport: {
        visible: [
          { producerId: 'a-v', width: 200 },
          { producerId: 'b-v', width: 500 },
          { producerId: 'me-v', width: 900 },
          { producerId: 'ghost', width: 900 },
        ],
        pinned: ['a'],
      },
      dominantPeerId: 'c',
    });
    expect(Object.fromEntries(plan.video)).toEqual({ 'a-v': 2, 'b-v': 1, 'c-v': 2, 'c-s': 2 });
  });

  test('an unseen, unpinned camera is not consumed', () => {
    expect(planConsumers(base).video.has('a-v')).toBe(false);
  });

  test('mode all ignores the viewport and takes every video at layer 2', () => {
    const plan = planConsumers({ ...base, mode: 'all' });
    expect(Object.fromEntries(plan.video)).toEqual({ 'a-v': 2, 'b-v': 2, 'c-v': 2, 'c-s': 2 });
  });
});
