/*
 * NumberField: a whole or decimal number with minus and plus steppers, such as grams in
 * a bag, dose, or brew minutes. You can also type a value. The field is a spinbutton:
 * Arrow Up/Down step by `step`, Page Up/Down by ten steps, Home/End jump to min/max.
 * A typed value is checked and clamped to min..max when you leave the field or press Enter.
 * The unit ("g", "min") shows after the number and is read out with it.
 */
import { useId, useState, type KeyboardEvent } from 'react';

import { cn } from '../lib/utils';
import { IconButton } from './icon-button';
import { MinusIcon, PlusIcon } from './icons';

export interface NumberFieldProps {
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Size of one step. Default 1. */
  step?: number;
  /** Short unit shown after the number, such as "g" or "min". */
  unit?: string;
  /** Unit as spoken, such as "grams". Defaults to `unit`. */
  unitLabel?: string;
  /** One line of help under the field. */
  description?: string;
  disabled?: boolean;
  className?: string;
}

function roundToStep(value: number, step: number): number {
  const decimals = (String(step).split('.')[1] ?? '').length;
  return Number(value.toFixed(decimals));
}

export function NumberField({
  label,
  value,
  onValueChange,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  step = 1,
  unit,
  unitLabel,
  description,
  disabled,
  className,
}: NumberFieldProps) {
  const id = useId();
  const descriptionId = useId();
  const [draft, setDraft] = useState(String(value));
  // When the value changes from outside, show it (React's "adjust state on prop change").
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(String(value));
  }

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const commit = (n: number) => {
    const next = roundToStep(clamp(n), step);
    setDraft(String(next));
    if (next !== value) onValueChange(next);
  };
  const commitDraft = () => {
    const parsed = Number(draft.replace(',', '.'));
    if (draft.trim() === '' || Number.isNaN(parsed)) setDraft(String(value));
    else commit(parsed);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const keys: Record<string, () => number> = {
      ArrowUp: () => value + step,
      ArrowDown: () => value - step,
      PageUp: () => value + step * 10,
      PageDown: () => value - step * 10,
      Home: () => min,
      End: () => max,
    };
    const next = keys[e.key];
    if (next) {
      const target = next();
      if (!Number.isFinite(target)) return;
      e.preventDefault();
      commit(target);
    } else if (e.key === 'Enter') {
      commitDraft();
    }
  };

  const spokenUnit = unitLabel ?? unit;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-subhead font-semibold text-text">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <IconButton
          label={`Decrease ${label}`}
          icon={<MinusIcon size={20} />}
          onClick={() => commit(value - step)}
          disabled={disabled || value <= min}
          tabIndex={-1}
        />
        <div className="relative flex min-h-11 items-center rounded-md border border-control bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
          <input
            id={id}
            role="spinbutton"
            inputMode="decimal"
            autoComplete="off"
            value={draft}
            disabled={disabled}
            aria-valuenow={value}
            aria-valuemin={Number.isFinite(min) ? min : undefined}
            aria-valuemax={Number.isFinite(max) ? max : undefined}
            aria-valuetext={spokenUnit ? `${value} ${spokenUnit}` : String(value)}
            aria-describedby={description ? descriptionId : undefined}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={onKeyDown}
            className={cn(
              'w-20 bg-transparent py-2 text-center text-body text-text outline-none disabled:opacity-50',
              unit && 'pr-1',
            )}
          />
          {unit ? (
            <span aria-hidden className="pr-3 text-body text-text-muted">
              {unit}
            </span>
          ) : null}
        </div>
        <IconButton
          label={`Increase ${label}`}
          icon={<PlusIcon size={20} />}
          onClick={() => commit(value + step)}
          disabled={disabled || value >= max}
          tabIndex={-1}
        />
      </div>
      {description ? (
        <p id={descriptionId} className="mt-1.5 text-footnote text-text-muted">
          {description}
        </p>
      ) : null}
    </div>
  );
}
