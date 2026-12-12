/*
 * TabBar: the app's bottom navigation, a frosted glass bar with an icon and a label per
 * tab. It knows nothing about routing: pass the router's link as `linkComponent` (it
 * receives href, className, aria-current and children) and mark the active tab.
 * The active tab gets aria-current="page", the theme's tint colour and a bolder label.
 */
import type { ComponentType, ReactNode } from 'react';

import { cn } from '../lib/utils';

export interface TabBarLinkProps {
  href: string;
  className?: string;
  'aria-current'?: 'page';
  children: ReactNode;
}

export interface TabBarItem {
  key: string;
  label: string;
  href: string;
  icon: ReactNode;
  active: boolean;
}

export interface TabBarProps {
  items: readonly TabBarItem[];
  /** The link element to render for each tab, such as an adapter around a router Link. */
  linkComponent: ComponentType<TabBarLinkProps>;
  /** Accessible name of the navigation. Default "Main". */
  label?: string;
  className?: string;
}

export function TabBar({
  items,
  linkComponent: LinkComponent,
  label = 'Main',
  className,
}: TabBarProps) {
  return (
    <nav
      aria-label={label}
      className={cn(
        'glass-surface fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)]',
        className,
      )}
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map((item) => (
          <li key={item.key} className="flex-1">
            <LinkComponent
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={cn(
                'flex min-h-12 flex-col items-center justify-center gap-0.5 px-1 pt-1.5 pb-1',
                'text-caption-2 transition-colors duration-150',
                item.active ? 'font-semibold text-tab' : 'font-medium text-text-muted',
              )}
            >
              {item.icon}
              <span>{item.label}</span>
            </LinkComponent>
          </li>
        ))}
      </ul>
    </nav>
  );
}
