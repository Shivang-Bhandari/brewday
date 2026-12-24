/*
 * TextField: a labelled one-line text input styled to the tokens. The UI kit has no text
 * field yet, so this lives here; it should move to the kit (settings has the same one).
 * Shows an error line, tied to the input with aria-describedby, when `error` is set.
 */
import { forwardRef, useId, type InputHTMLAttributes } from 'react';

import { AlertIcon } from '@brewday/ui/components/icons';
import { cn } from '@brewday/ui/lib/utils';

export interface TextFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'id' | 'onChange' | 'value'
> {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** One line of help under the field. */
  description?: string;
  /** Shown under the field when set; marks the field invalid. */
  error?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, value, onValueChange, description, error, className, type = 'text', ...rest },
  ref,
) {
  const id = useId();
  const descriptionId = useId();
  const errorId = useId();
  const describedBy = [description ? descriptionId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-subhead font-semibold text-text">
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        type={type}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          'min-h-11 w-full rounded-md border bg-surface px-3 text-body text-text',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
          error ? 'border-2 border-danger' : 'border-control',
        )}
        {...rest}
      />
      {description ? (
        <p id={descriptionId} className="mt-1.5 text-footnote text-text-muted">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1.5 flex items-center gap-1.5 text-footnote text-text">
          <AlertIcon size={16} className="shrink-0 text-danger" />
          {error}
        </p>
      ) : null}
    </div>
  );
});
