/*
 * Segmented: a row of 2 to 5 equal segments for one choice, iOS style. Use it for the
 * day's busyness (1 to 5) or for a view switch such as Week / Month.
 * It is a radio group: arrow keys move and select. Each option can have a short visible
 * label ("3") and a longer spoken one ("3, normal"). `busynessOptions` gives the
 * busyness scale ready to use.
 */
import * as RadioGroup from '@radix-ui/react-radio-group';
import { useId } from 'react';

import { cn } from '../lib/utils';

export interface SegmentOption<T extends string = string> {
  value: T;
  /** Short visible text, such as "3" or "Week". */
  label: string;
  /** What a screen reader says for this segment, such as "3, normal". Defaults to label. */
  accessibleLabel?: string;
  /** Shown under the control while this option is selected, such as "Normal day". */
  hint?: string;
}

export interface SegmentedProps<T extends string = string> {
  /** The question, such as "How busy is Thursday?". Also the group's accessible name. */
  label: string;
  hideLabel?: boolean;
  options: readonly SegmentOption<T>[];
  value: T | undefined;
  onValueChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

/** Busyness 1 to 5, read out as "1, light" to "5, very heavy". Wording is a placeholder. */
export const busynessOptions: readonly SegmentOption<'1' | '2' | '3' | '4' | '5'>[] = [
  { value: '1', label: '1', accessibleLabel: '1, light', hint: 'Light day' },
  { value: '2', label: '2', accessibleLabel: '2, fairly light', hint: 'Fairly light day' },
  { value: '3', label: '3', accessibleLabel: '3, normal', hint: 'Normal day' },
  { value: '4', label: '4', accessibleLabel: '4, heavy', hint: 'Heavy day' },
  { value: '5', label: '5', accessibleLabel: '5, very heavy', hint: 'Very heavy day' },
];

export function Segmented<T extends string = string>({
  label,
  hideLabel = false,
  options,
  value,
  onValueChange,
  disabled,
  className,
}: SegmentedProps<T>) {
  const labelId = useId();
  const hintId = useId();
  const hint = options.find((o) => o.value === value)?.hint;
  return (
    <div className={className}>
      <p
        id={labelId}
        className={cn('mb-2 text-subhead font-semibold text-text', hideLabel && 'sr-only')}
      >
        {label}
      </p>
      <RadioGroup.Root
        aria-labelledby={labelId}
        aria-describedby={hint ? hintId : undefined}
        value={value ?? ''}
        onValueChange={(v) => onValueChange(v as T)}
        disabled={disabled}
        orientation="horizontal"
        loop
        className="flex rounded-md border border-control bg-surface p-0.5"
      >
        {options.map((option) => (
          <RadioGroup.Item
            key={option.value}
            value={option.value}
            aria-label={option.accessibleLabel ?? option.label}
            className={cn(
              'min-h-11 flex-1 cursor-pointer rounded-sm text-subhead text-text-muted',
              'transition-colors duration-150 disabled:cursor-default disabled:opacity-50',
              'data-[state=checked]:bg-chip data-[state=checked]:font-semibold data-[state=checked]:text-text',
              'data-[state=checked]:shadow-[0_1px_3px_rgba(0,0,0,0.12)]',
            )}
          >
            {option.label}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      {hint ? (
        <p id={hintId} className="mt-1.5 text-footnote text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
