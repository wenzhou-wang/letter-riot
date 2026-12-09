import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSaved, persist } from '../src/ui/storage';

describe('saved options', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    });
  });

  it('keeps board, timer and other options', () => {
    const chosen = { ...loadSaved(), size: 5 as const, seconds: 120, minLength: 4 as const, mode: 'survival' as const, muted: true };
    persist(chosen);
    expect(loadSaved()).toEqual(chosen);
  });

  it('replaces a timer that is no longer offered', () => {
    persist({ ...loadSaved(), seconds: 30 });
    expect(loadSaved().seconds).toBe(90);
  });
});
