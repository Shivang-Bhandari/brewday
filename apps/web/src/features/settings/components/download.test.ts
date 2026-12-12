import { afterEach, describe, expect, it, vi } from 'vitest';

import { downloadBlob, exportFileName } from './download';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('downloadBlob', () => {
  it('clicks a temporary link named after the file, then frees the URL', () => {
    vi.useFakeTimers();
    const create = vi.fn(() => 'blob:fake');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });

    const blob = new Blob(['{}'], { type: 'application/json' });
    downloadBlob(blob, 'coffee-export-2026-12-14.json');

    expect(create).toHaveBeenCalledWith(blob);
    expect(clicked).toHaveLength(1);
    expect(clicked[0]!.download).toBe('coffee-export-2026-12-14.json');
    expect(clicked[0]!.getAttribute('href')).toBe('blob:fake');
    expect(document.querySelector('a[download]')).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith('blob:fake');
  });

  it('names the file by date', () => {
    expect(exportFileName('2026-01-05')).toBe('coffee-export-2026-01-05.json');
  });
});
