const minutes = (hhmm: string): number => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

function localMinutes(timeZone: string, now: Date): number {
  const format = (zone: string) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = format(timeZone);
  } catch {
    parts = format('UTC');
  }
  const part = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
  return part('hour') * 60 + part('minute');
}

export function inQuietHours(
  quiet: { start: string; end: string } | null,
  timeZone: string,
  now: Date,
): boolean {
  if (!quiet) return false;
  const [start, end] = [minutes(quiet.start), minutes(quiet.end)];
  if (start === end) return false;
  const at = localMinutes(timeZone, now);
  return start < end ? at >= start && at < end : at >= start || at < end;
}
