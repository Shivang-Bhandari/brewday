import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UpdateBanner } from './UpdateBanner';
import { createUpdatePrompt, type RegisterOptions } from './updatePrompt';

afterEach(cleanup);

/** A stand-in for vite-plugin-pwa's registerSW: records its options, never touches a browser. */
function mockRegister() {
  let options: RegisterOptions = {};
  const updateSW = vi.fn((_reloadPage?: boolean) => Promise.resolve());
  const register = vi.fn((given: RegisterOptions) => {
    options = given;
    return updateSW;
  });
  return { register, updateSW, options: () => options };
}

function fakeVisibility() {
  const target = new EventTarget();
  const doc = Object.assign(target, { visibilityState: 'visible' as DocumentVisibilityState });
  return {
    doc: doc as unknown as Pick<Document, 'addEventListener' | 'visibilityState'>,
    show() {
      doc.visibilityState = 'visible';
      target.dispatchEvent(new Event('visibilitychange'));
    },
    hide() {
      doc.visibilityState = 'hidden';
      target.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

describe('createUpdatePrompt', () => {
  it('registers once and starts with no update waiting', () => {
    const sw = mockRegister();
    const prompt = createUpdatePrompt(sw.register, { visibility: fakeVisibility().doc });
    expect(sw.register).toHaveBeenCalledTimes(1);
    expect(prompt.getSnapshot()).toBe(false);
  });

  it('marks an update as waiting when the new worker is ready, and tells subscribers once', () => {
    const sw = mockRegister();
    const prompt = createUpdatePrompt(sw.register, { visibility: fakeVisibility().doc });
    const listener = vi.fn();
    const unsubscribe = prompt.subscribe(listener);
    sw.options().onNeedRefresh?.();
    sw.options().onNeedRefresh?.();
    expect(prompt.getSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('activates the waiting worker only when asked', async () => {
    const sw = mockRegister();
    const prompt = createUpdatePrompt(sw.register, { visibility: fakeVisibility().doc });
    sw.options().onNeedRefresh?.();
    expect(sw.updateSW).not.toHaveBeenCalled();
    await prompt.reload();
    expect(sw.updateSW).toHaveBeenCalledTimes(1);
  });

  it('checks for a new version each time the page becomes visible again', () => {
    const sw = mockRegister();
    const visibility = fakeVisibility();
    createUpdatePrompt(sw.register, { visibility: visibility.doc });
    const update = vi.fn(() => Promise.resolve());
    sw.options().onRegisteredSW?.('/sw.js', { update } as unknown as ServiceWorkerRegistration);
    visibility.hide();
    expect(update).not.toHaveBeenCalled();
    visibility.show();
    visibility.show();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('logs a failed registration instead of throwing', () => {
    const sw = mockRegister();
    const warn = vi.fn();
    const prompt = createUpdatePrompt(sw.register, { visibility: fakeVisibility().doc, warn });
    const error = new Error('blocked');
    sw.options().onRegisterError?.(error);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be registered'), error);
    expect(prompt.getSnapshot()).toBe(false);
  });
});

describe('UpdateBanner', () => {
  it('shows nothing until an update waits, then "A new version is ready" with Reload', async () => {
    const sw = mockRegister();
    const prompt = createUpdatePrompt(sw.register, { visibility: fakeVisibility().doc });
    render(<UpdateBanner prompt={prompt} />);
    expect(screen.queryByText('A new version is ready')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();

    act(() => sw.options().onNeedRefresh?.());
    expect(screen.getByRole('status').textContent).toContain('A new version is ready');
    expect(screen.getByRole('complementary', { name: 'App update' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(sw.updateSW).toHaveBeenCalledTimes(1);
    expect((screen.getByRole('button', { name: 'Reload' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    await act(() => Promise.resolve());
  });

  it('lets the person try Reload again if activating fails', async () => {
    const sw = mockRegister();
    sw.updateSW.mockImplementationOnce(() => Promise.reject(new Error('gone')));
    const prompt = createUpdatePrompt(sw.register, { visibility: fakeVisibility().doc });
    render(<UpdateBanner prompt={prompt} />);
    act(() => sw.options().onNeedRefresh?.());
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    await act(() => Promise.resolve());
    expect((screen.getByRole('button', { name: 'Reload' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });
});
