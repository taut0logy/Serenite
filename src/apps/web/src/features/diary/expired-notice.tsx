import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { signInUrl } from '@/features/auth/sign-in-redirect';

export function ExpiredNotice({ message, action }: { message: string; action: string }) {
  return (
    <Alert>
      <AlertDescription className="grid gap-3">
        <p>{message}</p>
        <Button asChild variant="outline" className="justify-self-start">
          <a
            href={`${signInUrl(location.pathname, location.search)}&expired=1`}
            target="_blank"
            rel="noopener"
          >
            {action}
          </a>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
