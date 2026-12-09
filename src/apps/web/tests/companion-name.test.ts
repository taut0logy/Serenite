import { describe, expect, it } from 'vitest';
import { nameProblem, withName } from '../src/features/companion/default-name';

describe('companion name form', () => {
  it('maps server problem codes to field errors', () => {
    expect(nameProblem({ code: 'assistant.name_reserved', status: 422 })).toBe('name_reserved');
    expect(nameProblem({ code: 'assistant.name_invalid' })).toBe('name_invalid');
    expect(nameProblem({ code: 'assistant.rename_limit', status: 429 })).toBe('rename_limit');
    expect(nameProblem({ code: 'assistant.rate_limited' })).toBeNull();
    expect(nameProblem(null)).toBeNull();
  });

  it('fills the other-script name for the default and clears it for a custom name', () => {
    const base = { name: 'Serenite', nameAlt: 'সেরেনিটি' };
    const custom = withName(base, 'Rina');
    expect(custom).toEqual({ name: 'Rina', nameAlt: '' });
    expect(withName({ ...custom, nameAlt: 'রিনা' }, 'Rina2').nameAlt).toBe('রিনা');
    expect(withName(custom, 'Serenite')).toEqual(base);
  });
});
