import { mintJoinToken } from '@/features/groups/groups-api';
import { clearPass, loadPass } from './session-pass-store';
import { MeetError } from './signaling-client';

export type Credential = { joinToken: string } | { sessionPass: string };

export const FATAL = ['meet.session_invalid', 'meet.meeting_ended', 'meet.token_invalid'];

export async function openSession(
  occurrenceId: string,
  connect: (credential: Credential) => Promise<void>,
) {
  const pass = loadPass(occurrenceId);
  if (pass) {
    try {
      await connect({ sessionPass: pass });
      return;
    } catch (error) {
      if (!(error instanceof MeetError) || !FATAL.includes(error.code)) throw error;
      clearPass(occurrenceId);
    }
  }
  for (let attempt = 0; ; attempt++) {
    const { token } = await mintJoinToken(occurrenceId);
    try {
      await connect({ joinToken: token });
      return;
    } catch (error) {
      const again =
        error instanceof MeetError &&
        (error.code === 'meet.token_expired' || error.code === 'meet.token_used');
      if (!again || attempt > 0) throw error;
    }
  }
}
