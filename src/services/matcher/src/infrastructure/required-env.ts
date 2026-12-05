const PLACEHOLDER = /<[A-Z][A-Z0-9_]*>/;

export function requiredEnv(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key];
  if (!value) throw new Error(`${key} is not set`);
  if (PLACEHOLDER.test(value)) throw new Error(`${key} still holds a placeholder`);
  return value;
}
