/*
 * TextField: a one-line text input with a visible label, styled like the kit's DateField.
 * The UI kit has no text field yet; this one is local to onboarding and should move to
 * @brewday/ui (listed in the pull request).
 */
import { forwardRef, useId } from 'react';

import { cn } from '@brewday/ui/lib/utils';

export interface TextFieldProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** One line of help under the field. */
  description?: string;
  required?: boolean;
  disabled?: boolean;
  maxLength?: number;
  autoComplete?: string;
  className?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  {
    label,
    value,
    onValueChange,
    description,
    required,
    disabled,
    maxLength = 80,
    autoComplete = 'off',
    className,
  },
  ref,
) {
  const id = useId();
  const descriptionId = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-subhead font-semibold text-text">
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        type="text"
        value={value}
        required={required}
        aria-required={required || undefined}
        disabled={disabled}
        maxLength={maxLength}
        autoComplete={autoComplete}
        aria-describedby={description ? descriptionId : undefined}
        onChange={(e) => onValueChange(e.target.value)}
        className={cn(
          'min-h-11 w-full rounded-md border border-control bg-surface px-3 text-body text-text',
          'disabled:opacity-50',
        )}
      />
      {description ? (
        <p id={descriptionId} className="mt-1.5 text-footnote text-text-muted">
          {description}
        </p>
      ) : null}
    </div>
  );
});
