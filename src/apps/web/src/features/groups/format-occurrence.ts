const clock = (at: Date, locale: string, timeZone: string) =>
  new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone }).format(at);

export function formatOccurrence(
  startsAt: string,
  endsAt: string,
  locale: string,
  viewerZone: string,
  groupZone: string,
): { when: string; zoneNote: string | null } {
  const start = new Date(startsAt);
  const day = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: viewerZone,
  }).format(start);
  const when = `${day}, ${clock(start, locale, viewerZone)} - ${clock(new Date(endsAt), locale, viewerZone)}`;
  const zoneNote =
    viewerZone === groupZone ? null : `${clock(start, locale, groupZone)} (${groupZone})`;
  return { when, zoneNote };
}
