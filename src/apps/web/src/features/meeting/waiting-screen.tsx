'use client';

import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DeviceCheck } from './device-check';
import { JoinRefusal } from './lobby';
import { NotRecorded } from './not-recorded';
import type { MeetingState } from './meeting-reducer';
import type { LocalMedia } from './use-local-media';

export function WaitingScreen({
  state,
  local,
  name,
  hosted,
  groupId,
  onLeave,
  onRetry,
}: {
  state: MeetingState;
  local: LocalMedia;
  name: string;
  hosted: boolean;
  groupId: string;
  onLeave: () => void;
  onRetry: () => void;
}) {
  const t = useTranslations('meeting.waiting');
  const full = state.error === 'meet.room_full';
  return (
    <section className="grid min-w-0 gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">
        {hosted ? t('hosted') : t('unhosted')}
      </h1>
      {full ? (
        <JoinRefusal code="meet.room_full" groupId={groupId} onRetry={onRetry} />
      ) : (
        <Alert>
          <AlertDescription role="status">{t('body')}</AlertDescription>
        </Alert>
      )}
      <DeviceCheck local={local} name={name} />
      <NotRecorded />
      <Button variant="outline" size="lg" className="justify-self-start" onClick={onLeave}>
        {t('leave')}
      </Button>
    </section>
  );
}
