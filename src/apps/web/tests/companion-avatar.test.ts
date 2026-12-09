import { describe, expect, it } from 'vitest';
import { parseManifest } from '../src/features/companion/avatar-manifest';
import manifest from '../public/companion/manifest.json';

describe('companion manifest', () => {
  it('gives each voice one face and every expression its overlay', () => {
    const m = parseManifest(manifest);
    expect(Object.keys(m.faces).sort()).toEqual(['female', 'male']);
    expect(Object.keys(m.expressions)).toHaveLength(9);
  });

  it('drops faces outside the art folder and unsafe overlays', () => {
    const bad = {
      faces: { male: { src: 'https://x/y.svg', eyes: [1, 2, 3], mouth: [1, 2] } },
      expressions: { neutral: { mouth: 'url(x)', lid: 0, tilt: 0, wash: null } },
    };
    expect(parseManifest(bad)).toEqual({ faces: {}, expressions: {} });
  });
});
