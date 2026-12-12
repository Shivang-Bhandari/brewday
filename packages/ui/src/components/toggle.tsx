/*
 * Toggle: an on/off switch with a visible label, for settings that apply at once
 * ("Important day", "Frozen"). Built on Radix Switch (role "switch"); Space toggles it,
 * and tapping the label toggles it too. The "on" track uses the theme's tint colour,
 * which keeps at least 3:1 against the surface in every theme.
 */
import * as Switch from '@radix-ui/react-switch';
import { useId } from 'react';

import { cn } from '../lib/utils';

export interface ToggleProps {
  label: string;
  /** One line under the label explaining the setting. */
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function Toggle({
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  className,
}: ToggleProps) {
  const id = useId();
  const descriptionId = useId();
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-4 py-1', className)}>
      <div className="min-w-0">
        <label htmlFor={id} className="text-body text-text">
          {label}
        </label>
        {description ? (
          <p id={descriptionId} className="text-footnote text-text-muted">
            {description}
          </p>
        ) : null}
      </div>
      <Switch.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          'relative inline-flex h-[31px] w-[51px] shrink-0 cursor-pointer items-center rounded-pill border-2',
          'transition-colors duration-200 disabled:cursor-default disabled:opacity-50',
          'border-text-muted bg-surface data-[state=checked]:border-tab data-[state=checked]:bg-tab',
          // 44 px touch target around the 31 px track.
          'before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[""]',
        )}
      >
        <Switch.Thumb
          className={cn(
            'block size-[23px] rounded-pill bg-text-muted shadow-[0_2px_4px_rgba(0,0,0,0.2)]',
            'translate-x-0.5 transition-transform duration-200',
            'data-[state=checked]:translate-x-[22px] data-[state=checked]:bg-white',
          )}
        />
      </Switch.Root>
    </div>
  );
}
