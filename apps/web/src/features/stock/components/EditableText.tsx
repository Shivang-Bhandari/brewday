/*
 * A TextField that saves when you leave it or press Enter, as the week planner saves at
 * once. It keeps only the text being typed; the saved value comes from the live query.
 */
import { useState } from 'react';

import { TextField, type TextFieldProps } from './TextField';

export interface EditableTextProps extends Omit<
  TextFieldProps,
  'value' | 'onValueChange' | 'error' | 'onBlur' | 'onKeyDown'
> {
  /** The saved value. */
  value: string;
  /** Saves the new text (trimmed). Not called when nothing changed. */
  onCommit: (value: string) => void;
  /** Refuse an empty value with this message (for the name). */
  requiredMessage?: string;
  /** Returns an error message for a value that cannot be saved. */
  validate?: (value: string) => string | undefined;
}

export function EditableText({
  value,
  onCommit,
  requiredMessage,
  validate,
  ...rest
}: EditableTextProps) {
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);
  const [error, setError] = useState<string>();
  // Show a new saved value when it changes from outside.
  if (shown !== value) {
    setShown(value);
    setDraft(value);
    setError(undefined);
  }

  const commit = () => {
    const next = draft.trim();
    const problem =
      next === '' && requiredMessage ? requiredMessage : next === '' ? undefined : validate?.(next);
    setError(problem);
    if (problem || next === value) return;
    onCommit(next);
  };

  return (
    <TextField
      {...rest}
      value={draft}
      onValueChange={setDraft}
      error={error}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
    />
  );
}
