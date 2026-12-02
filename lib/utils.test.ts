import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('merges Tailwind utility classes and ignores falsy values', () => {
    expect(cn('px-2 py-1', false, null, undefined, 'px-4')).toBe('py-1 px-4');
  });
});
