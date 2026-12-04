import listed from 'disposable-email-domains' with { type: 'json' };
import wildcards from 'disposable-email-domains/wildcard.json' with { type: 'json' };

const DISPOSABLE = new Set<string>([...listed, ...wildcards]);

export const isDisposableEmail = (email: string): boolean => {
  const labels = email
    .slice(email.lastIndexOf('@') + 1)
    .toLowerCase()
    .split('.');
  return labels.some((_, i) => DISPOSABLE.has(labels.slice(i).join('.')));
};

export const honeypotFilled = (value: unknown): boolean => value !== undefined && value !== '';
