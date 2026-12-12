// @vitest-environment jsdom
import '../test/dom';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ChipGroup } from './chip-group';
import { busynessOptions, Segmented } from './segmented';
import { Toggle } from './toggle';

const ages = [
  { value: 'this_week', label: 'This week' },
  { value: 'two_weeks', label: 'Two weeks' },
  { value: 'older', label: 'Older' },
] as const;

function AgeChips({ onChange }: { onChange?: (v: string) => void }) {
  const [value, setValue] = useState<string | undefined>('this_week');
  return (
    <ChipGroup
      label="How old is the bag?"
      options={ages}
      value={value}
      onValueChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
    />
  );
}

describe('ChipGroup', () => {
  it('is a radio group named by its label with one radio per chip', () => {
    render(<AgeChips />);
    expect(screen.getByRole('radiogroup', { name: 'How old is the bag?' })).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'This week' }).getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  it('selects with a click and with the arrow keys', async () => {
    const onChange = vi.fn();
    render(<AgeChips onChange={onChange} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Older' }));
    expect(onChange).toHaveBeenLastCalledWith('older');

    const first = screen.getByRole('radio', { name: 'This week' });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    // Radix moves roving focus on the next tick.
    const second = screen.getByRole('radio', { name: 'Two weeks' });
    await waitFor(() => expect(document.activeElement).toBe(second));
    expect(second.getAttribute('aria-checked')).toBe('true');
    expect(onChange).toHaveBeenLastCalledWith('two_weeks');
  });

  it('shows a check mark on the chosen chip, not colour alone', () => {
    render(<AgeChips />);
    expect(screen.getByRole('radio', { name: 'This week' }).querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('radio', { name: 'Older' }).querySelector('svg')).toBeNull();
  });
});

function Busyness() {
  const [value, setValue] = useState<(typeof busynessOptions)[number]['value']>('3');
  return (
    <Segmented
      label="How busy is Thursday?"
      options={busynessOptions}
      value={value}
      onValueChange={setValue}
    />
  );
}

describe('Segmented', () => {
  it('reads each segment out as "n, word"', () => {
    render(<Busyness />);
    expect(screen.getByRole('radiogroup', { name: 'How busy is Thursday?' })).toBeTruthy();
    for (const name of ['1, light', '2, fairly light', '3, normal', '4, heavy', '5, very heavy']) {
      expect(screen.getByRole('radio', { name })).toBeTruthy();
    }
  });

  it('moves and selects with the arrow keys, wraps around, and updates the hint', async () => {
    render(<Busyness />);
    const normal = screen.getByRole('radio', { name: '3, normal' });
    expect(screen.getByText('Normal day')).toBeTruthy();
    normal.focus();
    fireEvent.keyDown(normal, { key: 'ArrowRight' });
    const heavy = screen.getByRole('radio', { name: '4, heavy' });
    await waitFor(() => expect(heavy.getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByText('Heavy day')).toBeTruthy();
    expect(screen.getByRole('radiogroup').getAttribute('aria-describedby')).toBeTruthy();

    fireEvent.keyDown(heavy, { key: 'ArrowRight' });
    const veryHeavy = screen.getByRole('radio', { name: '5, very heavy' });
    await waitFor(() => expect(document.activeElement).toBe(veryHeavy));
    fireEvent.keyDown(veryHeavy, { key: 'ArrowRight' });
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: '1, light' }).getAttribute('aria-checked')).toBe(
        'true',
      ),
    );
  });
});

describe('Toggle', () => {
  function Important() {
    const [on, setOn] = useState(false);
    return (
      <Toggle
        label="Important day"
        description="Gets your favourite coffee."
        checked={on}
        onCheckedChange={setOn}
      />
    );
  }

  it('is a switch named by its label and described by its help text', () => {
    render(<Important />);
    const sw = screen.getByRole('switch', { name: 'Important day' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(sw.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('toggles from the switch and from its label', () => {
    render(<Important />);
    const sw = screen.getByRole('switch', { name: 'Important day' });
    fireEvent.click(sw);
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByText('Important day'));
    expect(sw.getAttribute('aria-checked')).toBe('false');
  });
});
