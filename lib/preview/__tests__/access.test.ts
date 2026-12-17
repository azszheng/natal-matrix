import { describe, it, expect, afterEach, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
import { codeMatches, previewToken } from '../access';

afterEach(() => { delete process.env.PREVIEW_CODE; });

describe('preview access', () => {
  it('grants nothing when PREVIEW_CODE is unset', () => {
    expect(previewToken()).toBeNull();
    expect(codeMatches('anything')).toBe(false);
  });

  it('accepts only the configured code, and the token never contains it', () => {
    process.env.PREVIEW_CODE = 'tester-code';
    expect(codeMatches('tester-code')).toBe(true);
    expect(codeMatches('wrong')).toBe(false);
    expect(codeMatches(undefined)).toBe(false);
    expect(previewToken()).not.toContain('tester-code');
  });
});
