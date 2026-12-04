let lastMs = 0;
let seq = 0;

// RFC 9562 uuidv7; a 12-bit counter keeps ids increasing within one millisecond.
export function newEventId(): string {
  let ms = Date.now();
  if (ms <= lastMs) {
    seq += 1;
    if (seq > 0xfff) {
      lastMs += 1;
      seq = 0;
    }
    ms = lastMs;
  } else {
    lastMs = ms;
    seq = 0;
  }
  const b = crypto.getRandomValues(new Uint8Array(16));
  const t = ms.toString(16).padStart(12, '0');
  const hex = [...b.subarray(8)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const variant = ((b[8] ?? 0) & 0x3f) | 0x80;
  return [
    t.slice(0, 8),
    t.slice(8),
    `7${seq.toString(16).padStart(3, '0')}`,
    variant.toString(16).padStart(2, '0') + hex.slice(2, 4),
    hex.slice(4, 16),
  ].join('-');
}
