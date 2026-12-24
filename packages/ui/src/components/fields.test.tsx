// @vitest-environment jsdom
import '../test/dom';

import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { DateField } from './date-field';
import { NumberField } from './number-field';
import { TimeField } from './time-field';

function Dose({ onChange }: { onChange?: (n: number) => void }) {
  const [value, setValue] = useState(15);
  return (
    <NumberField
      label="Dose"
      value={value}
      onValueChange={(n) => {
        setValue(n);
        onChange?.(n);
      }}
      min={5}
      max={40}
      step={0.5}
      unit="g"
      unitLabel="grams"
    />
  );
}

function BrewTime({ onChange }: { onChange: (minutes: number) => void }) {
  const [minutes, setMinutes] = useState(2.5);
  return (
    <TimeField
      label="Brew time"
      minutes={minutes}
      onMinutesChange={(m) => {
        setMinutes(m);
        onChange(m);
      }}
      min={1}
      max={60}
    />
  );
}

describe('TimeField', () => {
  it('shows and says minutes and seconds, and steps by 30 seconds', () => {
    const onChange = vi.fn();
    render(<BrewTime onChange={onChange} />);
    const field = screen.getByRole('spinbutton', { name: 'Brew time' }) as HTMLInputElement;
    expect(field.value).toBe('2:30');
    expect(field.getAttribute('aria-valuetext')).toBe('2 minutes 30 seconds');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Brew time' }));
    expect(field.value).toBe('3:00');
    expect(onChange).toHaveBeenLastCalledWith(3);
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(3.5);
  });

  it('takes a typed time to the second, and keeps the old one when it cannot read it', () => {
    const onChange = vi.fn();
    render(<BrewTime onChange={onChange} />);
    const field = screen.getByRole('spinbutton', { name: 'Brew time' }) as HTMLInputElement;
    fireEvent.change(field, { target: { value: '2:45' } });
    fireEvent.blur(field);
    expect(onChange).toHaveBeenLastCalledWith(2.75);
    fireEvent.change(field, { target: { value: '2:99' } });
    fireEvent.blur(field);
    expect(field.value).toBe('2:45');
    fireEvent.change(field, { target: { value: '0:10' } });
    fireEvent.blur(field);
    expect(field.value).toBe('1:00');
  });
});

describe('NumberField', () => {
  it('is a spinbutton named by its label that reads its unit', () => {
    render(<Dose />);
    const field = screen.getByRole('spinbutton', { name: 'Dose' });
    expect(field.getAttribute('aria-valuenow')).toBe('15');
    expect(field.getAttribute('aria-valuetext')).toBe('15 grams');
    expect(field.getAttribute('aria-valuemin')).toBe('5');
    expect(field.getAttribute('aria-valuemax')).toBe('40');
  });

  it('steps with the arrow, page, Home and End keys', () => {
    render(<Dose />);
    const field = screen.getByRole('spinbutton', { name: 'Dose' });
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    expect(field.getAttribute('aria-valuenow')).toBe('15.5');
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    expect(field.getAttribute('aria-valuenow')).toBe('14.5');
    fireEvent.keyDown(field, { key: 'PageUp' });
    expect(field.getAttribute('aria-valuenow')).toBe('19.5');
    fireEvent.keyDown(field, { key: 'End' });
    expect(field.getAttribute('aria-valuenow')).toBe('40');
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    expect(field.getAttribute('aria-valuenow')).toBe('40');
    fireEvent.keyDown(field, { key: 'Home' });
    expect(field.getAttribute('aria-valuenow')).toBe('5');
  });

  it('accepts typing and clamps it when you leave the field', () => {
    const onChange = vi.fn();
    render(<Dose onChange={onChange} />);
    const field = screen.getByRole('spinbutton', { name: 'Dose' }) as HTMLInputElement;
    fireEvent.change(field, { target: { value: '18' } });
    fireEvent.blur(field);
    expect(onChange).toHaveBeenLastCalledWith(18);
    fireEvent.change(field, { target: { value: '400' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith(40);
    fireEvent.change(field, { target: { value: 'abc' } });
    fireEvent.blur(field);
    expect(field.value).toBe('40');
  });

  it('has named steppers that stop at the limits', () => {
    render(<Dose />);
    const increase = screen.getByRole('button', { name: 'Increase Dose' });
    const decrease = screen.getByRole('button', { name: 'Decrease Dose' });
    fireEvent.click(increase);
    expect(screen.getByRole('spinbutton').getAttribute('aria-valuenow')).toBe('15.5');
    fireEvent.keyDown(screen.getByRole('spinbutton'), { key: 'Home' });
    expect((decrease as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('DateField', () => {
  it('is labelled and refuses a date after max with a message', () => {
    const onChange = vi.fn();
    render(
      <DateField
        label="Roast date"
        value="2026-12-10"
        onValueChange={onChange}
        max="2026-12-12"
        outOfRangeMessage="The roast date can't be in the future."
      />,
    );
    const input = screen.getByLabelText('Roast date') as HTMLInputElement;
    expect(input.type).toBe('date');
    expect(input.max).toBe('2026-12-12');

    fireEvent.change(input, { target: { value: '2026-12-20' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const message = screen.getByText("The roast date can't be in the future.");
    expect(input.getAttribute('aria-describedby')).toContain(message.id);

    fireEvent.change(input, { target: { value: '2026-12-11' } });
    expect(onChange).toHaveBeenLastCalledWith('2026-12-11');
    expect(input.getAttribute('aria-invalid')).toBeNull();

    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });
});
