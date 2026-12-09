import { normalizePhone } from './contact-phone';

export interface ContactFields {
  name: string;
  senderName: string;
  phone: string;
  email: string;
  acknowledged: boolean;
}

export type ContactBody = {
  name: string;
  senderName: string;
  phone?: string;
  email?: string;
  acknowledged: true;
};

export type ContactIssue = 'name' | 'senderName' | 'reach' | 'phone' | 'email' | 'acknowledged';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkContact(
  f: ContactFields,
): { ok: true; body: ContactBody } | { ok: false; issue: ContactIssue } {
  const name = f.name.trim();
  const senderName = f.senderName.trim();
  const email = f.email.trim();
  if (!name || name.length > 60) return { ok: false, issue: 'name' };
  if (!senderName || senderName.length > 60) return { ok: false, issue: 'senderName' };
  if (!f.phone.trim() && !email) return { ok: false, issue: 'reach' };
  const phone = f.phone.trim() ? normalizePhone(f.phone) : undefined;
  if (phone === null) return { ok: false, issue: 'phone' };
  if (email && !EMAIL.test(email)) return { ok: false, issue: 'email' };
  if (!f.acknowledged) return { ok: false, issue: 'acknowledged' };
  return {
    ok: true,
    body: {
      name,
      senderName,
      ...(phone ? { phone } : {}),
      ...(email ? { email } : {}),
      acknowledged: true,
    },
  };
}
