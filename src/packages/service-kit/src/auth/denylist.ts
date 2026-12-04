// Revoked session ids, kept only until the tokens they cover would expire anyway.
export class SessionDenylist {
  private readonly entries = new Map<string, number>();

  add(sessionId: string, expiresAtSec: number): void {
    const now = Date.now() / 1000;
    for (const [id, exp] of this.entries) if (exp <= now) this.entries.delete(id);
    this.entries.set(sessionId, expiresAtSec);
  }

  has(sessionId: string, nowSec = Date.now() / 1000): boolean {
    const exp = this.entries.get(sessionId);
    if (exp === undefined) return false;
    if (exp > nowSec) return true;
    this.entries.delete(sessionId);
    return false;
  }
}
