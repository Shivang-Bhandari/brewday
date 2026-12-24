/*
 * ChipGroup: pick one of a few short options shown as chips, such as a bag's age
 * ("This week", "Two weeks", ...) or why you swapped a cup. It is a radio group:
 * Tab moves into the group, arrow keys move between chips and select them.
 * The chosen chip is filled with the accent colour and shows a check mark, so the
 * choice never rests on colour alone.
 */
import * as RadioGroup from '@radix-ui/react-radio-group';
import { useId } from 'react';

import { cn } from '../lib/utils';
import { CheckIcon } from './icons';

export interface ChipOption<T extends string = string> {
  value: T;
  label: string;
  /** What a screen reader says instead, where the label reads badly aloud ("2:30 min"). */
  spokenLabel?: string;
  disabled?: boolean;
}

export interface ChipGroupProps<T extends string = string> {
  /** Visible label for the group; also its accessible name. */
  label: string;
  /** Hide the label visually but keep it for screen readers. */
  hideLabel?: boolean;
  options: readonly ChipOption<T>[];
  value: T | undefined;
  onValueChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

export function ChipGroup<T extends string = string>({
  label,
  hideLabel = false,
  options,
  value,
  onValueChange,
  disabled,
  className,
}: ChipGroupProps<T>) {
  const labelId = useId();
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
        // Radix keeps an empty string as "no choice", so nothing is selected until one is picked.
        value={value ?? ''}
        onValueChange={(v) => onValueChange(v as T)}
        disabled={disabled}
        orientation="horizontal"
        loop
        className="flex flex-wrap gap-2"
      >
        {options.map((option) => (
          <RadioGroup.Item
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            aria-label={option.spokenLabel}
            className={cn(
              'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-sm border px-3.5 text-subhead',
              'transition-colors duration-150 disabled:cursor-default disabled:opacity-50',
              'border-control bg-surface text-text',
              'data-[state=checked]:border-accent data-[state=checked]:bg-accent',
              'data-[state=checked]:font-semibold data-[state=checked]:text-accent-text',
            )}
          >
            <RadioGroup.Indicator asChild>
              <CheckIcon size={16} />
            </RadioGroup.Indicator>
            {option.label}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}
