'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ReasonDialog } from '../reason-dialog';
import { StepUpRequired } from '../step-up';
import { useAdminProblem } from '../use-admin-problem';
import { useIdempotencyKey } from '../use-idempotency-key';
import { ROLES, usersApi, type Role, type UserDetail } from './users-api';

export function RolesEditor({ user, onChanged }: { user: UserDetail; onChanged: () => void }) {
  const t = useTranslations('admin.users');
  const problem = useAdminProblem();
  const withKey = useIdempotencyKey();
  const [chosen, setChosen] = useState<Set<Role>>(new Set(user.roles));
  const [asking, setAsking] = useState(false);
  const unchanged = chosen.size === user.roles.length && user.roles.every((r) => chosen.has(r));
  const toggle = (role: Role, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(role);
      else next.delete(role);
      return next;
    });

  const save = async (reason: string) => {
    try {
      await withKey('roles', (key) =>
        usersApi.setRoles(
          user.id,
          key,
          ROLES.filter((r) => chosen.has(r)),
          reason,
        ),
      );
      toast.success(t('done'));
      onChanged();
      return null;
    } catch (error) {
      return error instanceof StepUpRequired ? null : problem(error);
    }
  };

  return (
    <section className="grid gap-3" aria-labelledby="roles-title">
      <h2 id="roles-title" className="text-lg font-semibold">
        {t('person.roles')}
      </h2>
      <p className="text-sm text-muted-foreground">{t('person.rolesHint')}</p>
      <div className="grid gap-1">
        {ROLES.map((role) => (
          <div key={role} className="flex min-h-touch items-center gap-3">
            <Checkbox
              id={`role-${role}`}
              checked={chosen.has(role)}
              onCheckedChange={(v) => toggle(role, v === true)}
            />
            <Label htmlFor={`role-${role}`} className="flex-1 py-2">
              {t(`roles.${role}`)}
            </Label>
          </div>
        ))}
      </div>
      <Button
        className="justify-self-start"
        disabled={unchanged || chosen.size === 0}
        onClick={() => setAsking(true)}
      >
        {t('person.saveRoles')}
      </Button>
      <ReasonDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('person.rolesDialog')}
        confirmLabel={t('person.saveRoles')}
        onConfirm={save}
      />
    </section>
  );
}
