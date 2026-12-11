'use client';

import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { toast } from 'sonner';
import {
  assignFacilitator,
  attempt,
  loadFacilitators,
  type Facilitator,
  type Group,
} from './admin-api';
import { AccountSection } from '@/features/account/account-section';
import { problemCode, useGroupProblem } from './use-group-problem';
import { EmptyNote } from '@/components/empty-note';

const UNCHOSEN = '';
const NONE = 'none';

export function FacilitatorPicker({ group, onChanged }: { group: Group; onChanged: () => void }) {
  const t = useTranslations('groupAdmin.facilitator');
  const problem = useGroupProblem();
  const [people, setPeople] = useState<Facilitator[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [choice, setChoice] = useState(UNCHOSEN);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    const result = await attempt(loadFacilitators);
    if ('data' in result) setPeople(result.data);
    else setLoadError(result.error);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setPending(true);
    setError(null);
    const result = await attempt(() =>
      assignFacilitator(group.id, choice === NONE ? null : choice),
    );
    setPending(false);
    if ('data' in result) {
      toast.success(t('saved'));
      setChoice(UNCHOSEN);
      return onChanged();
    }
    setError(problem(result.error));
    if (problemCode(result.error) === 'group.not_a_facilitator') void load();
  };

  const errorNote = error && (
    <p id="facilitator-error" role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );

  return (
    <AccountSection title={t('title')} description={t('description')}>
      <p className="text-sm">
        {group.facilitatorName ? t('current', { name: group.facilitatorName }) : t('none')}
      </p>
      {!people && !loadError && <LoadingStatus />}
      {loadError !== null && (
        <LoadFailed
          message={`${t('loadFailed')} ${problem(loadError)}`}
          onRetry={() => void load()}
        />
      )}
      {people?.length === 0 && (
        <>
          <EmptyNote>{t('empty')}</EmptyNote>
          {errorNote}
        </>
      )}
      {people && people.length > 0 && (
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="facilitator-choice">{t('label')}</Label>
            <NativeSelect
              id="facilitator-choice"
              value={choice}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'facilitator-error' : undefined}
              onChange={(e) => {
                setChoice(e.target.value);
                setError(null);
              }}
            >
              <option value={UNCHOSEN}>{t('choose')}</option>
              <option value={NONE}>{t('unassign')}</option>
              {people.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
            {errorNote}
          </div>
          <Button
            disabled={pending || choice === UNCHOSEN}
            className="justify-self-start"
            onClick={() => void save()}
          >
            {pending && <Loader2Icon className="animate-spin" aria-hidden />}
            {t('save')}
          </Button>
        </div>
      )}
    </AccountSection>
  );
}
