import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DomainError } from '../../src/lib/db/errors';
import { parseInput } from '../../src/modules/shared/validation';

describe('parseInput', () => {
  const schema = z.object({ title: z.string().min(1) });

  it('returns the parsed value for valid input', () => {
    expect(parseInput(schema, { title: 'Ramen' })).toEqual({ title: 'Ramen' });
  });

  it('turns invalid input into a VALIDATION error that names the field', () => {
    try {
      parseInput(schema, { title: '' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).code).toBe('VALIDATION');
      expect((error as DomainError).message).toMatch(/^title:/);
    }
  });
});
