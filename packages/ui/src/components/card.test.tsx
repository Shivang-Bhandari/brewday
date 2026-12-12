// @vitest-environment jsdom
import '../test/dom';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BrewCard } from './brew-card';
import { Button } from './button';
import { Card } from './card';
import { PageHeader } from './page-header';
import { Tile } from './tile';

describe('Card', () => {
  it('renders a solid surface, or its child with asChild', () => {
    const { rerender } = render(<Card>Kenya AA</Card>);
    expect(screen.getByText('Kenya AA').className).toContain('bg-surface');
    rerender(
      <Card asChild>
        <section aria-label="Bag">Kenya AA</section>
      </Card>,
    );
    expect(screen.getByRole('region', { name: 'Bag' }).className).toContain('bg-surface');
  });
});

describe('BrewCard', () => {
  it('is a region named by the coffee, with its heading and on-card buttons', () => {
    render(
      <BrewCard
        eyebrow="8:00 AM · AeroPress"
        title="Kenya AA, Nyeri"
        details="Light roast · 15 g : 240 g · 85 °C"
        actions={
          <>
            <Button variant="onCard">Start brew</Button>
            <Button variant="onCard">Swap</Button>
          </>
        }
      />,
    );
    const region = screen.getByRole('region', { name: 'Kenya AA, Nyeri' });
    expect(screen.getByRole('heading', { level: 2, name: 'Kenya AA, Nyeri' })).toBeTruthy();
    expect(region.textContent).toContain('Light roast');
    expect(screen.getByRole('button', { name: 'Start brew' }).className).toContain('glass-card');
  });
});

describe('PageHeader', () => {
  it('makes the title the page h1 and shows the eyebrow and action', () => {
    render(<PageHeader eyebrow="Saturday, 12 Dec" title="Today" action={<Button>Edit</Button>} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
    expect(screen.getByText('Saturday, 12 Dec')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
  });
});

describe('Tile', () => {
  it('speaks the long label instead of the short one', () => {
    render(<Tile accessibleLabel="Sunday">SUN</Tile>);
    expect(screen.getByText('Sunday').className).toContain('sr-only');
    expect(screen.getByText('SUN').getAttribute('aria-hidden')).toBe('true');
  });
});
