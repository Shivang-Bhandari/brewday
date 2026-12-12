import { describe, expect, it } from 'vitest';

import { cn } from './utils';

describe('cn', () => {
  it('keeps a Brewday font size and a text colour together', () => {
    expect(cn('text-display-xl', 'text-text')).toBe('text-display-xl text-text');
  });

  it('lets a later class of the same kind win', () => {
    expect(cn('text-text', 'text-text-muted')).toBe('text-text-muted');
    expect(cn('rounded-md', 'rounded-pill')).toBe('rounded-pill');
    expect(cn('glass-action', 'glass-tint')).toBe('glass-tint');
  });

  it('drops falsy values', () => {
    expect(cn('p-4', false, undefined, null, 'mt-2')).toBe('p-4 mt-2');
  });
});
