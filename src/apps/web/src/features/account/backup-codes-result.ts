export type CodesResult = { data?: { backupCodes?: string[] } | null; error?: unknown };

// Null means the answer carried no codes, which the form reports as a plain failure.
export const codesOf = ({ data, error }: CodesResult): { codes: string[] } | { error: unknown } => {
  if (error) return { error };
  const codes = data?.backupCodes;
  return codes?.length ? { codes } : { error: new Error('no codes') };
};
