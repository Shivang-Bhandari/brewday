/*
 * Card: a solid surface panel with a border. Use it to group content that belongs
 * together, such as a bag's details or a settings block. For today's pick use BrewCard,
 * the one custom component in the design system.
 */
import { Slot } from '@radix-ui/react-slot';
import { forwardRef, type HTMLAttributes } from 'react';

import { cn } from '../lib/utils';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Render the child element (for example <section> or <article>) with card styles. */
  asChild?: boolean;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { asChild = false, className, ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'div';
  return (
    <Comp
      ref={ref}
      className={cn('rounded-lg border border-border bg-surface p-4 text-text', className)}
      {...props}
    />
  );
});
