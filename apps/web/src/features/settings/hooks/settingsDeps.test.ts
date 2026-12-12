import { afterEach, describe, expect, it, vi } from 'vitest';

import { browserPersisted, defaultSettingsDeps } from './settingsDeps';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('browserPersisted', () => {
  it('reports what navigator.storage.persisted says', async () => {
    vi.stubGlobal('navigator', { storage: { persisted: () => Promise.resolve(true) } });
    expect(await browserPersisted()).toBe(true);
  });

  it('is undefined when the browser has no answer or fails', async () => {
    vi.stubGlobal('navigator', {});
    expect(await browserPersisted()).toBeUndefined();
    vi.stubGlobal('navigator', { storage: { persisted: () => Promise.reject(new Error('x')) } });
    expect(await browserPersisted()).toBeUndefined();
  });
});

describe('defaultSettingsDeps', () => {
  it('uses the real data layer and the browser', () => {
    expect(typeof defaultSettingsDeps.useSettings).toBe('function');
    expect(defaultSettingsDeps.checkPersisted).toBe(browserPersisted);
    expect(defaultSettingsDeps.now()).toBeInstanceOf(Date);
  });
});
