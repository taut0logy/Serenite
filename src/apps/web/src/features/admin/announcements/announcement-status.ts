export const announcementStatus = (a: { sentAt: string | null; cancelledAt: string | null }) =>
  a.cancelledAt ? 'cancelled' : a.sentAt ? 'sent' : 'scheduled';
