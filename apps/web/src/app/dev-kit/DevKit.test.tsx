import { ToastProvider } from '@brewday/ui/components/toast';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';

import { bags6, FIXTURE_TODAY } from '../../fixtures';
import { DevKit } from './DevKit';
import { fixtureAge, sortableItems, weekday } from './fixtureProps';

afterEach(() => {
  cleanup();
  document.documentElement.dataset.theme = 'green-bean';
  document.documentElement.classList.remove('dark');
});

function renderKit(path = '/dev/kit') {
  const router = createMemoryRouter([{ path: '/dev/kit', element: <DevKit /> }], {
    initialEntries: [path],
  });
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
}

describe('/dev/kit', () => {
  it('shows every component from the brief (4.3) with fixture data', () => {
    renderKit();
    expect(screen.getByRole('heading', { level: 1, name: 'UI kit' })).toBeTruthy();
    // Button, IconButton
    expect(screen.getByRole('button', { name: 'Plan the week' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New bag' })).toBeTruthy();
    // Card / BrewCard with fixture bag 1
    expect(screen.getByRole('region', { name: bags6[0]?.name })).toBeTruthy();
    // ListRow
    expect(screen.getByRole('list', { name: 'This week' })).toBeTruthy();
    // ChipGroup, Segmented
    expect(screen.getByRole('radiogroup', { name: 'How old is the bag?' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: '5, very heavy' })).toBeTruthy();
    // Toggle, NumberField, DateField
    expect(screen.getByRole('switch', { name: 'Important day' })).toBeTruthy();
    expect(screen.getByRole('spinbutton', { name: 'Dose' })).toBeTruthy();
    expect(screen.getByLabelText('Roast date')).toBeTruthy();
    // SortableList
    expect(screen.getByRole('list', { name: 'Your bags, favourite first' })).toBeTruthy();
    // FreshnessBar in its phases
    expect(screen.getAllByText(/In its best days/).length).toBeGreaterThan(0);
    expect(screen.getByText(/^Resting/)).toBeTruthy();
    expect(screen.getByText(/In the freezer/)).toBeTruthy();
    expect(screen.getByText('Roast date unknown')).toBeTruthy();
    // Banner, EmptyState, Loading
    expect(screen.getByText(/fades before you can finish it/).textContent).toContain('Warning:');
    expect(screen.getByText('No bags yet. Add the first one you have open.')).toBeTruthy();
    expect(screen.getByText('Loading your bags').closest('[role="status"]')).not.toBeNull();
    // Sheet, ConfirmDialog, Toast triggers
    expect(screen.getByRole('button', { name: 'Open sheet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirm dialog' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show toast' })).toBeTruthy();
    // TabBar preview
    expect(screen.getByRole('navigation', { name: 'Tab bar preview' })).toBeTruthy();
  });

  it('switches theme and mode on <html> and restores them when it closes', () => {
    renderKit('/dev/kit?theme=guava-plum&mode=dark');
    const root = document.documentElement;
    expect(root.dataset.theme).toBe('guava-plum');
    expect(root.classList.contains('dark')).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    expect(root.classList.contains('dark')).toBe(false);
    cleanup();
    expect(root.dataset.theme).toBe('green-bean');
  });

  it('gives every id on the page once', () => {
    renderKit();
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('fixture mapping', () => {
  it('maps bags to plain props', () => {
    expect(weekday(FIXTURE_TODAY)).toEqual({ short: 'Mon', long: 'Monday' });
    expect(sortableItems(bags6).map((i) => i.label)[0]).toBe(bags6[0]?.name);
    // Bag 4 is frozen: roasted 2 Dec, 5 days frozen, so 12 - 5 = 7 days old on 14 Dec.
    expect(fixtureAge(bags6[3]!, FIXTURE_TODAY)).toBe(7);
  });
});
