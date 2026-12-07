'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import type { LocalMedia } from './use-local-media';

function Picker({
  label,
  devices,
  current,
  onPick,
}: {
  label: string;
  devices: MediaDeviceInfo[];
  current: string | undefined;
  onPick: (id: string) => void;
}) {
  const id = useId();
  if (devices.length === 0) return null;
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} value={current ?? ''} onChange={(e) => onPick(e.target.value)}>
        {devices.map((d, i) => (
          <option key={d.deviceId || i} value={d.deviceId}>
            {d.label || `${label} ${i + 1}`}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

export function DevicePicker({ local }: { local: LocalMedia }) {
  const t = useTranslations('meeting.lobby');
  const kind = (k: MediaDeviceKind) => local.devices.filter((d) => d.kind === k);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Picker
        label={t('micPicker')}
        devices={kind('audioinput')}
        current={local.tracks.audio?.getSettings().deviceId}
        onPick={(id) => void local.pick('audio', id)}
      />
      <Picker
        label={t('camPicker')}
        devices={kind('videoinput')}
        current={local.tracks.video?.getSettings().deviceId}
        onPick={(id) => void local.pick('video', id)}
      />
    </div>
  );
}
