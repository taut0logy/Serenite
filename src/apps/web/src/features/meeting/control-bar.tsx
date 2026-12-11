'use client';

import type { ReactNode } from 'react';
import {
  MicIcon,
  MicOffIcon,
  MonitorUpIcon,
  PhoneOffIcon,
  VideoIcon,
  VideoOffIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { LocalMedia } from './use-local-media';

export function ControlBar({
  local,
  canShare,
  sharing,
  onShare,
  onLeave,
  children,
}: {
  local: LocalMedia;
  canShare: boolean;
  sharing: boolean;
  onShare: () => void;
  onLeave: () => void;
  children?: ReactNode;
}) {
  const t = useTranslations('meeting.room');
  const { micOn, camOn, tracks } = local;
  return (
    <div className="sticky bottom-0 z-10 flex flex-wrap justify-center gap-2 border-t-2 border-foreground bg-background/95 py-3">
      <Button
        variant="outline"
        size="icon"
        aria-label={micOn ? t('muteMic') : t('unmuteMic')}
        aria-pressed={!micOn}
        disabled={!tracks.audio && local.status !== 'ready'}
        onClick={() => local.setMic(!micOn)}
      >
        {micOn ? <MicIcon aria-hidden /> : <MicOffIcon aria-hidden />}
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={camOn && tracks.video ? t('stopCam') : t('startCam')}
        aria-pressed={!(camOn && tracks.video)}
        onClick={() => void local.setCam(!(camOn && tracks.video))}
      >
        {camOn && tracks.video ? <VideoIcon aria-hidden /> : <VideoOffIcon aria-hidden />}
      </Button>
      {canShare && (
        <Button
          variant="outline"
          size="icon"
          aria-label={sharing ? t('stopShare') : t('share')}
          aria-pressed={sharing}
          onClick={onShare}
        >
          <MonitorUpIcon aria-hidden />
        </Button>
      )}
      {children}
      <Button variant="destructive" size="lg" onClick={onLeave}>
        <PhoneOffIcon aria-hidden />
        {t('leave')}
      </Button>
    </div>
  );
}
