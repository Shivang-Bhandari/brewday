/*
 * SortableList: a list you put in order, such as ranking your bags from favourite down.
 * Built on dnd-kit with three ways to move an item:
 * - Drag the handle (pointer or touch).
 * - Keyboard on the handle: Space or Enter picks the item up, arrow keys move it,
 *   Space or Enter drops it, Escape cancels. Each step is announced.
 * - Move up and Move down buttons on every row, so no one has to drag (WCAG 2.5.7).
 * The list never reorders itself: it calls onReorder with the new order of ids, and the
 * caller saves it and passes the new `items` back.
 */
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type ScreenReaderInstructions,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { cn } from '../lib/utils';
import { IconButton } from './icon-button';
import { ChevronDownIcon, ChevronUpIcon, GripIcon } from './icons';

export interface SortableItem {
  id: string;
  /** Plain-text name used in announcements and button labels. */
  label: string;
  /** What the row shows. Defaults to the label. */
  content?: ReactNode;
}

export interface SortableListProps {
  /** Accessible name of the list, such as "Your bags, favourite first". */
  label: string;
  items: readonly SortableItem[];
  onReorder: (orderedIds: string[]) => void;
  /** Show the 1-based position before each row. Default true. */
  showPosition?: boolean;
  className?: string;
}

const instructions: ScreenReaderInstructions = {
  draggable:
    'To move this item, press Space or Enter to pick it up. Use the arrow keys to move it, ' +
    'Space or Enter to drop it, or Escape to cancel. You can also use the Move up and Move down buttons.',
};

function position(items: readonly SortableItem[], id: UniqueIdentifier | undefined): number {
  return items.findIndex((item) => item.id === id) + 1;
}

export function SortableList({
  label,
  items,
  onReorder,
  showPosition = true,
  className,
}: SortableListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [message, setMessage] = useState('');
  const pendingFocus = useRef<{ id: string; direction: 'up' | 'down' } | null>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());

  const nameOf = (id: UniqueIdentifier | undefined) =>
    items.find((item) => item.id === id)?.label ?? 'Item';
  const total = items.length;

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${nameOf(active.id)}. It is at position ${position(items, active.id)} of ${total}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} moved to position ${position(items, over.id)} of ${total}.`
        : `${nameOf(active.id)} is no longer over the list.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} dropped at position ${position(items, over.id)} of ${total}.`
        : `${nameOf(active.id)} dropped.`,
    onDragCancel: ({ active }) =>
      `Moving cancelled. ${nameOf(active.id)} stays at position ${position(items, active.id)} of ${total}.`,
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = items.findIndex((item) => item.id === active.id);
    const to = items.findIndex((item) => item.id === over.id);
    onReorder(arrayMove([...items], from, to).map((item) => item.id));
  };

  const move = (index: number, direction: 'up' | 'down') => {
    const to = direction === 'up' ? index - 1 : index + 1;
    const item = items[index];
    if (!item || to < 0 || to >= total) return;
    pendingFocus.current = { id: item.id, direction };
    setMessage(`${item.label} moved to position ${to + 1} of ${total}.`);
    onReorder(arrayMove([...items], index, to).map((i) => i.id));
  };

  // After a button move the row is re-rendered in its new place; keep focus on it.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    const row = rowRefs.current.get(pending.id);
    if (!row) return;
    const buttons = row.querySelectorAll<HTMLButtonElement>('button[data-move]');
    const wanted = [...buttons].find((b) => b.dataset.move === pending.direction);
    const fallback = [...buttons].find((b) => !b.disabled);
    (wanted && !wanted.disabled ? wanted : fallback)?.focus();
  }, [items]);

  return (
    <div className={className}>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{ announcements, screenReaderInstructions: instructions }}
      >
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ol
            aria-label={label}
            className="divide-y divide-border rounded-md border border-border bg-surface px-3"
          >
            {items.map((item, index) => (
              <SortableRow
                key={item.id}
                item={item}
                index={index}
                total={total}
                showPosition={showPosition}
                onMove={move}
                rowRef={(el) => {
                  if (el) rowRefs.current.set(item.id, el);
                  else rowRefs.current.delete(item.id);
                }}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <p role="status" aria-live="polite" className="sr-only">
        {message}
      </p>
    </div>
  );
}

interface SortableRowProps {
  item: SortableItem;
  index: number;
  total: number;
  showPosition: boolean;
  onMove: (index: number, direction: 'up' | 'down') => void;
  rowRef: (el: HTMLLIElement | null) => void;
}

function SortableRow({ item, index, total, showPosition, onMove, rowRef }: SortableRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  return (
    <li
      ref={(el) => {
        setNodeRef(el);
        rowRef(el);
      }}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
      }}
      className={cn(
        'relative flex min-h-14 items-center gap-2 bg-surface py-1.5',
        isDragging && 'z-10 rounded-sm shadow-lg',
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={`Reorder ${item.label}`}
        className="inline-flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-text-muted active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripIcon size={20} />
      </button>
      {showPosition ? (
        <span
          aria-hidden
          className="w-5 shrink-0 text-center text-subhead font-semibold text-text-muted"
        >
          {index + 1}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 text-body text-text">{item.content ?? item.label}</span>
      <IconButton
        data-move="up"
        label={`Move ${item.label} up`}
        icon={<ChevronUpIcon size={20} />}
        variant="quiet"
        disabled={index === 0}
        onClick={() => onMove(index, 'up')}
      />
      <IconButton
        data-move="down"
        label={`Move ${item.label} down`}
        icon={<ChevronDownIcon size={20} />}
        variant="quiet"
        disabled={index === total - 1}
        onClick={() => onMove(index, 'down')}
      />
    </li>
  );
}
