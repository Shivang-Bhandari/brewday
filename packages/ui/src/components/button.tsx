/*
 * Button: every action in Brewday. All buttons are Liquid Glass (design system v0.3).
 *
 * When to use which variant:
 * - primary: the one main action on a screen ("Start brew", "Plan the week"). Use at most
 *   one per screen. Theme-tinted glass. Its label is 20px bold so it counts as large text:
 *   white on the cherry glass of green bean light is 3.65:1, which passes only for large text.
 * - secondary: every other action. Glass tinted with the chip colour.
 * - quiet: low-weight actions in a row of text ("Not now", "Edit"). No fill.
 * - danger: actions that remove or finish something. The label stays in the text colour and a
 *   red warning icon carries the signal, because system red on the surface is below 4.5:1.
 * - onCard: buttons on the brew card. Clear glass on green bean's solid card, action glass on
 *   guava-plum's white card.
 * Minimum touch target is 44 x 44 px for every variant and size.
 */
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

import { cn } from '../lib/utils';
import { AlertIcon } from './icons';

export const buttonVariants = cva(
  [
    'relative inline-flex min-h-11 min-w-11 shrink-0 select-none items-center justify-center gap-2',
    'rounded-pill px-5 text-center font-sans',
    'transition-[transform,background-color,box-shadow,opacity] duration-150 ease-out',
    'active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50',
    'cursor-pointer',
  ],
  {
    variants: {
      variant: {
        primary: 'glass-action min-h-12 px-6 text-title-s font-bold',
        secondary: 'glass-tint text-headline',
        quiet: 'bg-transparent text-headline text-text hover:bg-chip/60',
        danger:
          'glass-solid border-[1.5px] border-danger text-headline text-text [&>svg:first-child]:text-danger',
        onCard: 'glass-card text-headline focus-visible:outline-card-text',
      },
      fullWidth: {
        true: 'w-full',
        false: '',
      },
    },
    defaultVariants: { variant: 'secondary', fullWidth: false },
  },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  /** Render the child element (for example a router link) with button styles instead of a <button>. */
  asChild?: boolean;
  /** Icon shown before the label. Danger buttons get a warning icon when none is given. */
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, fullWidth, asChild = false, icon, type, children, ...props },
  ref,
) {
  const leading = icon ?? (variant === 'danger' ? <AlertIcon size={20} /> : null);
  const classes = cn(buttonVariants({ variant, fullWidth }), className);
  if (asChild) {
    return (
      <Slot ref={ref} className={classes} {...props}>
        {children}
      </Slot>
    );
  }
  return (
    <button ref={ref} type={type ?? 'button'} className={classes} {...props}>
      {leading}
      {children}
    </button>
  );
});
