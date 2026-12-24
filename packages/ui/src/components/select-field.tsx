/*
 * SelectField: a labelled drop-down for one choice from a longer list, such as a coffee's
 * growing region. It is the phone's own picker (a native <select>), so it works with every
 * keyboard, screen reader and text size. For five options or fewer use ChipGroup.
 */
import { useId, type ReactNode } from 'react';

import { cn } from '../lib/utils';
import { ChevronDownIcon } from './icons';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps {
  label: string;
  options: readonly SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  /** One line under the field, read out with it. */
  description?: ReactNode;
  className?: string;
}

export function SelectField({
  label,
  options,
  value,
  onValueChange,
  description,
  className,
}: SelectFieldProps) {
  const id = useId();
  const descriptionId = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-subhead font-semibold text-text">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          aria-describedby={description ? descriptionId : undefined}
          className={cn(
            'min-h-11 w-full cursor-pointer appearance-none rounded-md border border-control',
            'bg-surface pr-10 pl-3 text-body text-text',
          )}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          size={20}
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-text-muted"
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
