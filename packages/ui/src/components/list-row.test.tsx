// @vitest-environment jsdom
import '../test/dom';

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ListGroup, ListRow } from './list-row';

describe('ListGroup and ListRow', () => {
  it('names the list by its label and lists each row', () => {
    render(
      <ListGroup label="This week">
        <ListRow title="Ethiopia Guji" subtitle="V60 · 9:00 AM" />
        <ListRow title="Colombia Huila" subtitle="Moka pot" />
      </ListGroup>,
    );
    const list = screen.getByRole('list', { name: 'This week' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).queryByRole('button')).toBeNull();
  });

  it('makes the whole row one button when onPress is given', () => {
    const onPress = vi.fn();
    render(
      <ListGroup>
        <ListRow title="Kenya AA" subtitle="12 cups left" trailing="Peak" onPress={onPress} />
      </ListGroup>,
    );
    const button = screen.getByRole('button', { name: /Kenya AA/ });
    expect(button.textContent).toContain('12 cups left');
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('puts the row content inside a link with asChild', () => {
    render(
      <ListGroup>
        <ListRow asChild title="Kenya AA" subtitle="Peak">
          {/* ListRow fills the link with the row's content. */}
          {/* eslint-disable-next-line jsx-a11y/anchor-has-content */}
          <a href="/stock/1" />
        </ListRow>
      </ListGroup>,
    );
    const link = screen.getByRole('link', { name: /Kenya AA/ });
    expect(link.getAttribute('href')).toBe('/stock/1');
    expect(link.className).toContain('min-h-11');
  });
});
