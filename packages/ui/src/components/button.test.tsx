// @vitest-environment jsdom
import '../test/dom';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './button';
import { IconButton } from './icon-button';
import { PlusIcon } from './icons';

describe('Button', () => {
  it('is a focusable button named by its label, type "button" by default', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Start brew</Button>);
    const button = screen.getByRole('button', { name: 'Start brew' });
    expect(button.getAttribute('type')).toBe('button');
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('keeps a 44 px minimum touch target in every variant', () => {
    for (const variant of ['primary', 'secondary', 'quiet', 'danger', 'onCard'] as const) {
      const { unmount } = render(<Button variant={variant}>Go</Button>);
      const cls = screen.getByRole('button', { name: 'Go' }).className;
      expect(cls).toContain('min-h-1');
      expect(cls).toContain('min-w-11');
      unmount();
    }
  });

  it('uses large bold text on the primary glass (it passes contrast only as large text)', () => {
    render(<Button variant="primary">Plan the week</Button>);
    const cls = screen.getByRole('button', { name: 'Plan the week' }).className;
    expect(cls).toContain('glass-action');
    expect(cls).toContain('text-title-s');
    expect(cls).toContain('font-bold');
  });

  it('gives danger a warning icon and keeps its label in the text colour', () => {
    render(<Button variant="danger">Finish bag</Button>);
    const button = screen.getByRole('button', { name: 'Finish bag' });
    expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(button.className).toContain('text-text');
  });

  it('cannot be pressed while disabled', () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders its child with button styles when asChild is set', () => {
    render(
      <Button asChild variant="secondary">
        <a href="/plan">Open plan</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Open plan' });
    expect(link.className).toContain('glass-tint');
  });
});

describe('IconButton', () => {
  it('is named by its label and shows it as a tooltip', () => {
    render(<IconButton label="Add a bag" icon={<PlusIcon />} />);
    const button = screen.getByRole('button', { name: 'Add a bag' });
    expect(button.getAttribute('title')).toBe('Add a bag');
    expect(button.className).toContain('size-11');
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
