import { useCallback, useState } from 'react';

/**
 * Open state that works both controlled (`open` given) and uncontrolled (`defaultOpen`),
 * and always reports changes through `onOpenChange`. Used by Sheet and ConfirmDialog.
 */
export function useControllableOpen(
  open: boolean | undefined,
  defaultOpen: boolean | undefined,
  onOpenChange: ((open: boolean) => void) | undefined,
): [boolean, (next: boolean) => void] {
  const [inner, setInner] = useState(defaultOpen ?? false);
  const controlled = open !== undefined;
  const value = controlled ? open : inner;
  const setValue = useCallback(
    (next: boolean) => {
      if (!controlled) setInner(next);
      onOpenChange?.(next);
    },
    [controlled, onOpenChange],
  );
  return [value, setValue];
}
