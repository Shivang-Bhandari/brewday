// @vitest-environment jsdom
import '../test/dom';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Banner } from './banner';
import { Button } from './button';
import { EmptyState } from './empty-state';
import { FreshnessBar, freshnessText } from './freshness-bar';
import { Loaded } from './loaded';
import { Loading, Skeleton } from './skeleton';
import { TabBar, type TabBarLinkProps } from './tab-bar';
import { ToastProvider, useToast } from './toast';

const curve = { restDays: 7, peakEndDay: 28, fadeEndDay: 45 };

describe('freshnessText', () => {
  it.each([
    [null, false, 'Roast date unknown'],
    [3, false, 'Resting, at its best in 4 days'],
    [6, false, 'Resting, at its best in 1 day'],
    [7, false, 'In its best days, 21 days left'],
    [16, false, 'In its best days, 12 days left'],
    [28, false, 'In its best days, last day today'],
    [36, false, 'Past its best, fading over the next 9 days'],
    [50, false, 'Past its best'],
    [7, true, 'In the freezer, paused at day 7'],
  ] as const)('age %s, frozen %s: %s', (ageDays, frozen, text) => {
    expect(freshnessText({ ...curve, ageDays, frozen })).toBe(text);
  });
});

describe('FreshnessBar', () => {
  it('shows the sentence and hides the bar from screen readers', () => {
    const { container } = render(<FreshnessBar {...curve} ageDays={16} />);
    expect(screen.getByText('In its best days, 12 days left').className).not.toContain('sr-only');
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
    const marker = screen.getByTestId('freshness-marker');
    expect(parseFloat(marker.style.left)).toBeGreaterThan(20);
    expect(parseFloat(marker.style.left)).toBeLessThan(40);
  });

  it('keeps the sentence for screen readers when hideText is set, and drops the marker for an unknown age', () => {
    render(<FreshnessBar {...curve} ageDays={null} hideText />);
    expect(screen.getByText('Roast date unknown').className).toContain('sr-only');
    expect(screen.queryByTestId('freshness-marker')).toBeNull();
  });
});

describe('Banner', () => {
  it('says "Warning:" for a warning and offers its action', () => {
    render(
      <Banner tone="warning" action={<Button variant="quiet">See plan</Button>}>
        Old Estate will go stale before you finish it.
      </Banner>,
    );
    expect(screen.getByText(/Old Estate will go stale/).textContent).toContain('Warning:');
    expect(screen.getByRole('button', { name: 'See plan' })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('is a polite status only when live', () => {
    render(<Banner live>Saved.</Banner>);
    expect(screen.getByRole('status').textContent).toContain('Note: Saved.');
  });
});

describe('EmptyState', () => {
  it('shows one sentence and one action', () => {
    render(
      <EmptyState message="No bags yet." action={<Button variant="primary">Add a bag</Button>} />,
    );
    expect(screen.getByText('No bags yet.')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});

describe('Loading and Skeleton', () => {
  it('announces loading once and hides the skeleton blocks', () => {
    const { container } = render(
      <Loading label="Loading your bags">
        <Skeleton className="h-6" />
      </Loading>,
    );
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('Loading your bags');
    expect(status.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelector('.bd-skeleton')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Loaded', () => {
  function Show({ value }: { value: string[] | null | undefined }) {
    return (
      <Loaded value={value} fallback={<Loading />}>
        {(v) => <p>{v === null ? 'none' : `${v.length} bags`}</p>}
      </Loaded>
    );
  }

  it('shows the fallback only while the value is undefined', () => {
    const { rerender } = render(<Show value={undefined} />);
    expect(screen.getByRole('status').textContent).toBe('Loading');
    rerender(<Show value={[]} />);
    expect(screen.getByText('0 bags')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    rerender(<Show value={null} />);
    expect(screen.getByText('none')).toBeTruthy();
  });
});

describe('Toast', () => {
  function Brew({ onUndo }: { onUndo: () => void }) {
    const toast = useToast();
    return (
      <Button
        onClick={() =>
          toast.show({
            message: 'Brewed.',
            actionLabel: 'Undo',
            onAction: onUndo,
            actionAltText: 'Undo the brew',
          })
        }
      >
        Brewed
      </Button>
    );
  }

  it('shows the message with an Undo action in a polite region', async () => {
    const onUndo = vi.fn();
    render(
      <ToastProvider>
        <Brew onUndo={onUndo} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Brewed' }));
    expect(screen.getByText('Brewed.')).toBeTruthy();
    // Radix announces the toast through a polite live region, never an assertive one.
    await waitFor(() => {
      const live = [...document.querySelectorAll('[aria-live]')].map((e) =>
        e.getAttribute('aria-live'),
      );
      expect(live).toContain('polite');
      expect(live).not.toContain('assertive');
    });
    const undo = screen.getByRole('button', { name: 'Undo' });
    await act(async () => {
      fireEvent.click(undo);
    });
    expect(onUndo).toHaveBeenCalledOnce();
  });

  it('has a named Dismiss button', () => {
    render(
      <ToastProvider>
        <Brew onUndo={() => {}} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Brewed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Brewed.')).toBeNull();
  });

  it('throws a clear error outside the provider', () => {
    function Bare() {
      useToast();
      return null;
    }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Bare />)).toThrow('useToast must be used inside <ToastProvider>');
    spy.mockRestore();
  });
});

describe('TabBar', () => {
  function Anchor({ href, children, ...rest }: TabBarLinkProps & { children: ReactNode }) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  }

  it('is a named navigation with the active tab marked as the current page', () => {
    render(
      <TabBar
        linkComponent={Anchor}
        items={[
          { key: 'today', label: 'Today', href: '/', icon: null, active: true },
          { key: 'plan', label: 'Schedule', href: '/plan', icon: null, active: false },
        ]}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav.querySelectorAll('a')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Today' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Schedule' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('link', { name: 'Schedule' }).getAttribute('href')).toBe('/plan');
  });
});
