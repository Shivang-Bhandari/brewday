/*
 * DateField: a native date input styled to the tokens, so each phone shows its own date
 * picker. Values are 'YYYY-MM-DD' strings (calendar dates, no time zone).
 *
 * For a roast date pass `max` = today: a later date is refused, the field shows
 * `outOfRangeMessage`, and onValueChange is not called. An emptied field reports undefined.
 * Dates compare as text, which is correct for 'YYYY-MM-DD'.
 */
import { useId, useState } from 'react';

import { cn } from '../lib/utils';
import { AlertIcon } from './icons';

export interface DateFieldProps {
  label: string;
  /** 'YYYY-MM-DD', or undefined when empty. */
  value: string | undefined;
  onValueChange: (value: string | undefined) => void;
  /** Latest allowed date, 'YYYY-MM-DD'. For roast dates, today. */
  max?: string;
  /** Earliest allowed date, 'YYYY-MM-DD'. */
  min?: string;
  /** Shown when a date outside min..max is entered. */
  outOfRangeMessage?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
}

export function DateField({
  label,
  value,
  onValueChange,
  max,
  min,
  outOfRangeMessage = 'Pick a date in the allowed range.',
  description,
  disabled,
  className,
}: DateFieldProps) {
  const id = useId();
  const descriptionId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState(value ?? '');
  const [error, setError] = useState(false);
  // When the value changes from outside, show it (React's "adjust state on prop change").
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(value ?? '');
    setError(false);
  }

  const onChange = (next: string) => {
    setDraft(next);
    if (next === '') {
      setError(false);
      onValueChange(undefined);
      return;
    }
    const outOfRange = (max !== undefined && next > max) || (min !== undefined && next < min);
    setError(outOfRange);
    if (!outOfRange) onValueChange(next);
  };

  const describedBy = [description ? descriptionId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-subhead font-semibold text-text">
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={draft}
        min={min}
        max={max}
        disabled={disabled}
        aria-invalid={error || undefined}
        aria-describedby={describedBy || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'min-h-11 w-full rounded-md border bg-surface px-3 text-body text-text',
          'disabled:opacity-50 [color-scheme:inherit]',
          error ? 'border-danger border-2' : 'border-control',
        )}
      />
      {description ? (
        <p id={descriptionId} className="mt-1.5 text-footnote text-text-muted">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1.5 flex items-center gap-1.5 text-footnote text-text">
          <AlertIcon size={16} className="shrink-0 text-danger" />
          {outOfRangeMessage}
        </p>
      ) : null}
    </div>
  );
}
