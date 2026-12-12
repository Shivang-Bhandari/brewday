import { BeanIcon, CalendarIcon, SettingsIcon, SunIcon } from '@brewday/ui/components/icons';
import type { TabBarLinkProps } from '@brewday/ui/components/tab-bar';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** The tab a feature route belongs to, read from its route `handle: { tab }`. */
export type TabKey = 'today' | 'plan' | 'stock' | 'settings';

/*
 * Routes follow the brief (/, /plan, /stock, /settings); labels follow the design
 * system (Today, Schedule, Beans). The design system's fourth tab, "Log", has no screen
 * in the MVP, so Settings takes its place.
 */
export const TABS: readonly { key: TabKey; label: string; href: string; icon: ReactNode }[] = [
  { key: 'today', label: 'Today', href: '/', icon: <SunIcon /> },
  { key: 'plan', label: 'Schedule', href: '/plan', icon: <CalendarIcon /> },
  { key: 'stock', label: 'Beans', href: '/stock', icon: <BeanIcon /> },
  { key: 'settings', label: 'Settings', href: '/settings', icon: <SettingsIcon /> },
];

export function isTabKey(value: unknown): value is TabKey {
  return TABS.some((tab) => tab.key === value);
}

/** Adapts React Router's Link to the TabBar's link prop (the UI kit knows no router). */
export function RouterTabLink({ href, ...rest }: TabBarLinkProps) {
  return <Link to={href} {...rest} />;
}
