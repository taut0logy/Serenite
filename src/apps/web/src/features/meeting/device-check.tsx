'use client';

import { useId } from 'react';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { DevicePicker } from './device-picker';
import { MicMeter } from './mic-meter';
import { PermissionHelp } from './permission-help';
import type { LocalMedia } from './use-local-media';
import { VideoTile } from './video-tile';

export function DeviceCheck({ local, name }: { local: LocalMedia; name: string }) {
  const t = useTranslations('meeting.lobby');
  const audioOnlyId = useId();
  const { status, tracks, micOn, camOn } = local;
  return (
    <div className="grid min-w-0 gap-4">
      <VideoTile
        name={name}
        stream={tracks.video && camOn ? local.stream : null}
        mirrored
        micOff={!micOn || !tracks.audio}
        className="w-full max-w-xl"
      />
      {(status === 'denied' || status === 'absent') && (
        <PermissionHelp
          absent={status === 'absent'}
          onRetry={() => void local.start(local.audioOnly)}
        />
      )}
      {status === 'ready' && (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              aria-pressed={micOn}
              disabled={!tracks.audio}
              onClick={() => local.setMic(!micOn)}
            >
              {micOn ? <MicIcon aria-hidden /> : <MicOffIcon aria-hidden />}
              {micOn ? t('micOn') : t('micOff')}
            </Button>
            {!local.audioOnly && (
              <Button
                variant="outline"
                aria-pressed={camOn && !!tracks.video}
                disabled={!tracks.video}
                onClick={() => void local.setCam(!camOn)}
              >
                {camOn ? <VideoIcon aria-hidden /> : <VideoOffIcon aria-hidden />}
                {camOn ? t('camOn') : t('camOff')}
              </Button>
            )}
          </div>
          <MicMeter track={micOn ? tracks.audio : null} />
          <DevicePicker local={local} />
          <div className="flex min-h-touch items-center gap-3">
            <Checkbox
              id={audioOnlyId}
              checked={local.audioOnly}
              onCheckedChange={(checked) => void local.setAudioOnly(checked === true)}
            />
            <Label htmlFor={audioOnlyId}>{t('audioOnly')}</Label>
          </div>
        </>
      )}
    </div>
  );
}
