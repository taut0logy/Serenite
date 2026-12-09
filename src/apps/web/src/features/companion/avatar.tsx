import type { Expression } from './live-client';

interface Face {
  brow: number;
  eye: number;
  mouth: string;
}

const FACES: Record<Expression, Face> = {
  neutral: { brow: 0, eye: 5, mouth: 'M38 66 H62' },
  warm: { brow: 0, eye: 5, mouth: 'M36 64 Q50 74 64 64' },
  happy: { brow: -2, eye: 6, mouth: 'M34 62 Q50 80 66 62' },
  encouraging: { brow: -3, eye: 5, mouth: 'M36 64 Q50 76 64 64' },
  listening: { brow: -1, eye: 6, mouth: 'M40 67 Q50 70 60 67' },
  thinking: { brow: -4, eye: 4, mouth: 'M40 68 Q50 64 62 68' },
  concerned: { brow: 4, eye: 5, mouth: 'M38 70 Q50 63 62 70' },
  serious: { brow: 2, eye: 4, mouth: 'M38 67 H62' },
  speaking: { brow: 0, eye: 5, mouth: 'M40 62 Q50 76 60 62 Z' },
};

export function Avatar({ expression, label }: { expression: Expression; label: string }) {
  const f = FACES[expression];
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={label}
      data-expression={expression}
      className="size-24 shrink-0 text-primary sm:size-32"
    >
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="currentColor"
        fillOpacity="0.12"
        stroke="currentColor"
        strokeWidth="2"
      />
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" fill="none">
        <path d={`M30 ${38 - f.brow} L44 ${38 + f.brow}`} />
        <path d={`M70 ${38 - f.brow} L56 ${38 + f.brow}`} />
        <path d={f.mouth} />
      </g>
      <ellipse cx="37" cy="47" rx="3.5" ry={f.eye} fill="currentColor" />
      <ellipse cx="63" cy="47" rx="3.5" ry={f.eye} fill="currentColor" />
    </svg>
  );
}
