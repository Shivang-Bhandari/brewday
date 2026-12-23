/*
 * ListGroup and ListRow: iOS-style grouped lists, such as the week's cups or the bags in
 * stock. A ListGroup is a rounded surface with dividers; each ListRow is one item in it.
 *
 * A row has a title, an optional subtitle, and optional leading and trailing content.
 * Long text wraps; it is never cut off, so a long coffee name or reason can be read.
 * - With `onPress`, the whole row is one button (44 px tall at least).
 * - With `asChild`, the row's content goes inside your element, such as a router link:
 *   <ListRow asChild title="Kenya AA"><Link to="/stock/1" /></ListRow>
 * In both cases the trailing slot must not hold another control, since a button or link
 * cannot contain one. For a row with its own switch or button, leave out onPress.
 */
import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';

import { cn } from '../lib/utils';

export interface ListGroupProps extends HTMLAttributes<HTMLUListElement> {
  /** Small heading above the group, such as "This week". Also names the list. */
  label?: string;
  children: ReactNode;
}

export function ListGroup({ label, className, children, ...props }: ListGroupProps) {
  const labelId = useId();
  return (
    <div>
      {label ? (
        <h2
          id={labelId}
          className="mb-1.5 px-1 text-footnote font-semibold tracking-wide text-text-muted uppercase"
        >
          {label}
        </h2>
      ) : null}
      {/* Safari drops the list role when list-style is none; keep it explicit. */}
      {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
      <ul
        role="list"
        aria-labelledby={label ? labelId : undefined}
        className={cn(
          'divide-y divide-border rounded-md border border-border bg-surface px-3',
          className,
        )}
        {...props}
      >
        {children}
      </ul>
    </div>
  );
}

export interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Content before the title, such as a day tile or a rank number. */
  leading?: ReactNode;
  /** Content after the title, such as a value or a chevron. No controls when the row is pressable. */
  trailing?: ReactNode;
  /** Makes the whole row a button. */
  onPress?: () => void;
  /** Put the row's content inside the single child element (for links). */
  asChild?: boolean;
  /** The child element for asChild. */
  children?: ReactElement<{ className?: string; children?: ReactNode }>;
  className?: string;
}

const rowLayout = 'flex min-h-11 w-full items-center gap-3 py-2.5 text-left';
const pressable =
  'cursor-pointer rounded-sm transition-colors duration-150 hover:bg-chip/40 active:bg-chip/60';

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  asChild = false,
  children,
  className,
}: ListRowProps) {
  const content = (
    <>
      {leading ? <span className="shrink-0">{leading}</span> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body wrap-anywhere text-text">{title}</span>
        {subtitle ? (
          <span className="text-footnote wrap-anywhere text-text-muted">{subtitle}</span>
        ) : null}
      </span>
      {trailing ? <span className="shrink-0 text-subhead text-text-muted">{trailing}</span> : null}
    </>
  );

  let inner: ReactNode;
  if (asChild) {
    const child = Children.only(children);
    if (!isValidElement(child)) throw new Error('ListRow asChild needs one element child');
    inner = cloneElement(child, {
      className: cn(rowLayout, pressable, child.props.className),
      children: content,
    });
  } else if (onPress) {
    inner = (
      <button type="button" onClick={onPress} className={cn(rowLayout, pressable)}>
        {content}
      </button>
    );
  } else {
    inner = <div className={rowLayout}>{content}</div>;
  }

  return <li className={className}>{inner}</li>;
}
