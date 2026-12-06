import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { MeetError, type Admission, type Clock, type SessionPasses } from '../application/ports.js';

const PASS_TYP = 'meet-pass';
const AFTER_END_SECONDS = 900;
const MAX_SECONDS = 4 * 3600;

const Claims = z.object({
  sub: z.string().min(1),
  occ: z.string().min(1),
  grp: z.string().min(1),
  name: z.string().min(1),
  role: z.enum(['facilitator', 'participant']),
  hosted: z.boolean(),
  capacity: z.number().int().min(3).max(12),
  starts: z.number().int().positive(),
  ends: z.number().int().positive(),
});

export const createSessionPasses = (secret: Uint8Array, clock: Clock): SessionPasses => ({
  issue(a, now) {
    const iat = Math.floor(now.getTime() / 1000);
    const ends = Math.floor(a.ends.getTime() / 1000);
    return new SignJWT({
      occ: a.occurrenceId,
      grp: a.groupId,
      name: a.name,
      role: a.role,
      hosted: a.hosted,
      capacity: a.capacity,
      starts: Math.floor(a.starts.getTime() / 1000),
      ends,
    })
      .setProtectedHeader({ alg: 'HS256', typ: PASS_TYP })
      .setIssuer('meet')
      .setSubject(a.userId)
      .setIssuedAt(iat)
      .setExpirationTime(Math.min(ends + AFTER_END_SECONDS, iat + MAX_SECONDS))
      .sign(secret);
  },
  async verify(pass): Promise<Admission & { issuedAt: Date }> {
    try {
      const { payload } = await jwtVerify(pass, secret, {
        algorithms: ['HS256'],
        typ: PASS_TYP,
        issuer: 'meet',
        requiredClaims: ['exp', 'iat'],
        currentDate: clock(),
      });
      const c = Claims.parse(payload);
      return {
        userId: c.sub,
        name: c.name,
        role: c.role,
        occurrenceId: c.occ,
        groupId: c.grp,
        starts: new Date(c.starts * 1000),
        ends: new Date(c.ends * 1000),
        hosted: c.hosted,
        capacity: c.capacity,
        issuedAt: new Date((payload.iat ?? 0) * 1000),
      };
    } catch {
      throw new MeetError('meet.session_invalid');
    }
  },
});
