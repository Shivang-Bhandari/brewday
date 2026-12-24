/*
 * MethodChecklist: which brew methods suit a bag, as a group of checkboxes. The kit has
 * no checkbox yet, so this lives here (a kit candidate). Every method starts ticked;
 * the bag stores an empty list for "all methods", as the contract says.
 */
import { useId } from 'react';

import { Duration } from '@brewday/ui/components/duration';
import { CheckIcon } from '@brewday/ui/components/icons';
import { cn } from '@brewday/ui/lib/utils';

import type { BrewMethod, Id } from '../../../contracts';

export interface MethodChecklistProps {
  label?: string;
  methods: readonly BrewMethod[];
  /** The ticked methods. */
  checked: ReadonlySet<Id>;
  onToggle: (methodId: Id, checked: boolean) => void;
  error?: string;
}

export function MethodChecklist({
  label = 'Suits these methods',
  methods,
  checked,
  onToggle,
  error,
}: MethodChecklistProps) {
  const errorId = useId();
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="mb-2 text-subhead font-semibold text-text">{label}</legend>
      <div className="flex flex-col">
        {methods.map((m) => {
          const on = checked.has(m.id);
          return (
            <label
              key={m.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-1 text-body text-text"
            >
              <input
                type="checkbox"
                className="peer sr-only"
                checked={on}
                onChange={(e) => onToggle(m.id, e.target.checked)}
              />
              <span
                aria-hidden
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-sm border-2',
                  'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus',
                  on ? 'border-accent bg-accent text-accent-text' : 'border-text-muted bg-surface',
                )}
              >
                {on ? <CheckIcon size={16} /> : null}
              </span>
              <span>
                {m.name}
                <span className="text-text-muted">
                  {' · '}
                  <Duration minutes={m.minutes} />
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-footnote text-text">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** The ticked set for a bag: all methods when its list is empty. */
export function checkedMethods(methodIds: readonly Id[], methods: readonly BrewMethod[]): Set<Id> {
  return new Set(methodIds.length === 0 ? methods.map((m) => m.id) : methodIds);
}

/** The list to store: empty when every method is ticked. */
export function toMethodIds(checked: ReadonlySet<Id>, methods: readonly BrewMethod[]): Id[] {
  const ids = methods.filter((m) => checked.has(m.id)).map((m) => m.id);
  return ids.length === methods.length ? [] : ids;
}
