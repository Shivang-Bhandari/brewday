import { describe, expect, it } from 'vitest';

import { routes } from './index';

describe('rotation routes', () => {
  it('serves the Schedule screen at /plan under the plan tab', () => {
    expect(routes).toHaveLength(1);
    expect(routes[0]?.path).toBe('plan');
    expect(routes[0]?.handle).toEqual({ tab: 'plan' });
    expect(routes[0]?.element).toBeTruthy();
  });
});
