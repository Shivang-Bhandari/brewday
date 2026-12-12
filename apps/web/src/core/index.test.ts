import { describe, expect, it } from 'vitest';

import { NotImplementedError } from '../contracts';
import type { CoreApi } from '../contracts';
import { core } from '.';

// Wave 0: every CoreApi function exists and throws until wave 1 implements it.
const NAMES: (keyof CoreApi)[] = [
  'defaultCurve',
  'estimateRoastDate',
  'ageDays',
  'freshnessFactor',
  'dayWeight',
  'gramsLeft',
  'plan',
];

describe('core stubs', () => {
  it('has exactly the CoreApi functions', () => {
    expect(Object.keys(core).sort()).toEqual([...NAMES].sort());
  });

  it.each(NAMES)('%s throws NotImplementedError', (name) => {
    const fn = core[name] as () => unknown;
    expect(() => fn()).toThrow(NotImplementedError);
  });
});
