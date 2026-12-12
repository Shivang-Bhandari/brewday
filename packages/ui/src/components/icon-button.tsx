/*
 * IconButton: a round 44 x 44 px glass button that shows only an icon, such as Close or
 * a stepper's minus. `label` is required: it is the button's accessible name (and its
 * tooltip), because the icon alone says nothing to a screen reader.
 */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

import { cn } from '../lib/utils';
import { buttonVariants, type ButtonVariant } from './button';

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'children'
> {
  /** Accessible name, for example "Close" or "Increase dose". */
  label: string;
  /** The icon to show (decorative). */
  icon: ReactNode;
  /** Same variants as Button. Default secondary. */
  variant?: ButtonVariant;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = 'secondary', className, type, title, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      aria-label={label}
      title={title ?? label}
      className={cn(
        buttonVariants({ variant }),
        'size-11 min-h-11 px-0 text-text',
        variant === 'primary' && 'text-action-text',
        variant === 'onCard' && 'text-card-action-text',
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  );
});
