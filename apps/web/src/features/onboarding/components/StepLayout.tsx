/*
 * StepLayout: the frame of each onboarding step. A page header with "Step N of 5" over
 * the step's title (the page's h1), the step's content, and a footer with the step's
 * actions. When `focusOnMount` is set, focus moves to the title once the step shows, so
 * keyboard and screen reader users start at the new content.
 */
import { PageHeader } from '@brewday/ui/components/page-header';
import { useEffect, useRef, type ReactNode } from 'react';

export interface StepLayoutProps {
  /** 1-based step number, or undefined to leave the eyebrow out. */
  stepNumber?: number;
  title: string;
  /** One calm sentence under the title. */
  intro?: string;
  children: ReactNode;
  /** The step's buttons: the main one first. */
  footer?: ReactNode;
  focusOnMount: boolean;
}

export const STEP_COUNT = 5;

export function StepLayout({
  stepNumber,
  title,
  intro,
  children,
  footer,
  focusOnMount,
}: StepLayoutProps) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusOnMount) return;
    // The shell focuses <main> after each navigation, in an effect that runs after this
    // one; waiting one task lets the title take focus last.
    const timer = setTimeout(() => {
      const heading = root.current?.querySelector('h1');
      if (!heading) return;
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: false });
    }, 0);
    return () => clearTimeout(timer);
  }, [focusOnMount]);

  return (
    <div ref={root} className="flex flex-col gap-4 pb-4">
      <PageHeader
        title={title}
        eyebrow={stepNumber ? `Step ${stepNumber} of ${STEP_COUNT}` : undefined}
      />
      {intro ? <p className="-mt-2 text-body text-text-muted">{intro}</p> : null}
      {children}
      {footer ? <div className="mt-2 flex flex-col gap-2">{footer}</div> : null}
    </div>
  );
}
