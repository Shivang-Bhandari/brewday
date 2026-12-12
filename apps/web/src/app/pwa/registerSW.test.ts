import { describe, expect, it, vi } from 'vitest';

import { createRegisterSW } from './registerSW';

class FakeWorker extends EventTarget {
  postMessage = vi.fn();
  constructor(public state: ServiceWorkerState) {
    super();
  }
  moveTo(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  update = vi.fn(() => Promise.resolve());
  /** The browser found a new sw.js and started installing it. */
  found(worker: FakeWorker) {
    this.installing = worker;
    this.dispatchEvent(new Event('updatefound'));
  }
}

class FakeContainer extends EventTarget {
  controller: FakeWorker | null;
  registration = new FakeRegistration();
  register = vi.fn((_url: string, _options?: RegistrationOptions) =>
    Promise.resolve(this.registration),
  );
  constructor(controlled: boolean) {
    super();
    this.controller = controlled ? new FakeWorker('activated') : null;
  }
}

function setup(controlled: boolean) {
  const container = new FakeContainer(controlled);
  const reload = vi.fn();
  const register = createRegisterSW({
    container: container as unknown as ServiceWorkerContainer,
    reload,
    swUrl: '/sw.js',
    scope: '/',
  });
  const onNeedRefresh = vi.fn();
  const onRegisteredSW = vi.fn();
  const onRegisterError = vi.fn();
  return { container, reload, register, onNeedRefresh, onRegisteredSW, onRegisterError };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createRegisterSW', () => {
  it('registers /sw.js for the whole app', async () => {
    const t = setup(false);
    t.register({ onRegisteredSW: t.onRegisteredSW });
    await settle();
    expect(t.container.register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    expect(t.onRegisteredSW).toHaveBeenCalledWith('/sw.js', t.container.registration);
  });

  it('does not prompt on the very first install (nothing old to replace)', async () => {
    const t = setup(false);
    const first = new FakeWorker('installing');
    t.container.registration.installing = first;
    t.register({ onNeedRefresh: t.onNeedRefresh });
    await settle();
    first.moveTo('installed');
    expect(t.onNeedRefresh).not.toHaveBeenCalled();
  });

  it('prompts when a new version finishes installing while the old one runs the page', async () => {
    const t = setup(true);
    t.register({ onNeedRefresh: t.onNeedRefresh });
    await settle();
    const next = new FakeWorker('installing');
    t.container.registration.found(next);
    expect(t.onNeedRefresh).not.toHaveBeenCalled();
    next.moveTo('installed');
    expect(t.onNeedRefresh).toHaveBeenCalledTimes(1);
  });

  it('prompts on open when a new version is already waiting', async () => {
    const t = setup(true);
    t.container.registration.waiting = new FakeWorker('installed');
    t.register({ onNeedRefresh: t.onNeedRefresh });
    await settle();
    expect(t.onNeedRefresh).toHaveBeenCalledTimes(1);
  });

  it('Reload asks the waiting worker to take over, then reloads the page once', async () => {
    const t = setup(true);
    const waiting = new FakeWorker('installed');
    t.container.registration.waiting = waiting;
    const updateSW = t.register({ onNeedRefresh: t.onNeedRefresh });
    await settle();
    expect(t.reload).not.toHaveBeenCalled();

    await updateSW(true);
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(t.reload).not.toHaveBeenCalled();

    t.container.dispatchEvent(new Event('controllerchange'));
    t.container.dispatchEvent(new Event('controllerchange'));
    expect(t.reload).toHaveBeenCalledTimes(1);
  });

  it('never reloads on its own when no update was offered', async () => {
    const t = setup(true);
    t.register({ onNeedRefresh: t.onNeedRefresh });
    await settle();
    t.container.dispatchEvent(new Event('controllerchange'));
    expect(t.reload).not.toHaveBeenCalled();
  });

  it('reports a failed registration', async () => {
    const t = setup(false);
    const error = new Error('insecure origin');
    t.container.register.mockImplementationOnce(() => Promise.reject(error));
    const updateSW = t.register({ onRegisterError: t.onRegisterError });
    await settle();
    expect(t.onRegisterError).toHaveBeenCalledWith(error);
    await expect(updateSW()).resolves.toBeUndefined();
  });

  it('does nothing where the browser has no service workers', async () => {
    const register = createRegisterSW({ container: undefined });
    const onRegisterError = vi.fn();
    await expect(register({ onRegisterError })()).resolves.toBeUndefined();
    expect(onRegisterError).not.toHaveBeenCalled();
  });
});
