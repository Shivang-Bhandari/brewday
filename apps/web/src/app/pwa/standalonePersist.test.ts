import { describe, expect, it, vi } from 'vitest';

import {
  persistOnFirstStandaloneOpen,
  STANDALONE_PERSIST_KEY,
  type StandalonePersistEnv,
} from './standalonePersist';

function env(fields: Partial<StandalonePersistEnv> = {}) {
  const store = new Map<string, string>();
  const request = vi.fn(() => Promise.resolve(true));
  const flags = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
  const e: StandalonePersistEnv = {
    isStandalone: () => true,
    persisted: () => Promise.resolve(false),
    request,
    flags,
    ...fields,
  };
  return { env: e, request: (fields.request ?? request) as ReturnType<typeof vi.fn>, store };
}

describe('persistOnFirstStandaloneOpen', () => {
  it('does nothing in a browser tab', async () => {
    const t = env({ isStandalone: () => false });
    await expect(persistOnFirstStandaloneOpen(t.env)).resolves.toBe('not_standalone');
    expect(t.request).not.toHaveBeenCalled();
    expect(t.store.size).toBe(0);
  });

  it('asks again on the first installed open, then never again on this device', async () => {
    const t = env();
    await expect(persistOnFirstStandaloneOpen(t.env)).resolves.toBe('granted');
    await expect(persistOnFirstStandaloneOpen(t.env)).resolves.toBe('already_asked');
    expect(t.request).toHaveBeenCalledTimes(1);
    expect(t.store.get(STANDALONE_PERSIST_KEY)).toBe('granted');
  });

  it('records a refusal so a prompting browser is not asked on every open', async () => {
    const t = env({ request: vi.fn(() => Promise.resolve(false)) });
    await expect(persistOnFirstStandaloneOpen(t.env)).resolves.toBe('refused');
    await expect(persistOnFirstStandaloneOpen(t.env)).resolves.toBe('already_asked');
    expect(t.request).toHaveBeenCalledTimes(1);
  });

  it('does not ask when the browser already keeps the data', async () => {
    const t = env({ persisted: () => Promise.resolve(true) });
    await expect(persistOnFirstStandaloneOpen(t.env)).resolves.toBe('already_kept');
    expect(t.request).not.toHaveBeenCalled();
  });

  it('asks when the browser cannot say whether it keeps the data', async () => {
    const t = env({ persisted: () => Promise.resolve(undefined) });
    await expect(persistOnFirstStandaloneOpen(t.env)).resolves.toBe('granted');
    expect(t.request).toHaveBeenCalledTimes(1);
  });
});
