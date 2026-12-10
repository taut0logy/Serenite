import { initialsOf } from './account-paths';

export function AvatarHeader({ name, email }: { name: string; email: string }) {
  return (
    <div className="flex items-center gap-4">
      <span
        aria-hidden
        className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground"
      >
        {initialsOf(name)}
      </span>
      <div className="grid min-w-0 gap-0.5">
        <p className="break-words font-medium">{name}</p>
        <p className="break-all text-sm text-muted-foreground">{email}</p>
      </div>
    </div>
  );
}
