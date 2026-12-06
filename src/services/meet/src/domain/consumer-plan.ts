export type PlanProducer = {
  producerId: string;
  peerId: string;
  kind: 'audio' | 'video';
  source: 'mic' | 'cam' | 'screen';
};
export type Layer = 0 | 1 | 2;
export type ConsumerPlanInput = {
  ownPeerId: string;
  producers: PlanProducer[];
  viewport: { visible: Array<{ producerId: string; width: number }>; pinned: string[] };
  dominantPeerId: string | null;
  mode: 'viewport' | 'all';
};

export const layerForWidth = (width: number): Layer => (width < 320 ? 0 : width < 640 ? 1 : 2);

export function planConsumers(input: ConsumerPlanInput): {
  audio: Set<string>;
  video: Map<string, Layer>;
} {
  const others = input.producers.filter((p) => p.peerId !== input.ownPeerId);
  const audio = new Set(others.filter((p) => p.kind === 'audio').map((p) => p.producerId));
  const video = new Map<string, Layer>();
  const widths = new Map(input.viewport.visible.map((t) => [t.producerId, t.width]));
  const top = new Set([...input.viewport.pinned, input.dominantPeerId]);
  for (const p of others) {
    if (p.kind !== 'video') continue;
    const width = widths.get(p.producerId);
    if (input.mode === 'all' || p.source === 'screen' || top.has(p.peerId))
      video.set(p.producerId, 2);
    else if (width !== undefined) video.set(p.producerId, layerForWidth(width));
  }
  return { audio, video };
}
