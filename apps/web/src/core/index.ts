/**
 * Decision core. Wave 0 stub: every function throws NotImplementedError.
 * Wave 1, package 2 replaces this file with real pure functions
 * (see docs/briefs/wave-1.md section 2). Imports only from contracts.
 */
import { NotImplementedError } from '../contracts';
import type { CoreApi } from '../contracts';

function stub(name: keyof CoreApi): never {
  throw new NotImplementedError(`core.${name}`);
}

export const defaultCurve: CoreApi['defaultCurve'] = () => stub('defaultCurve');
export const estimateRoastDate: CoreApi['estimateRoastDate'] = () => stub('estimateRoastDate');
export const ageDays: CoreApi['ageDays'] = () => stub('ageDays');
export const freshnessFactor: CoreApi['freshnessFactor'] = () => stub('freshnessFactor');
export const dayWeight: CoreApi['dayWeight'] = () => stub('dayWeight');
export const gramsLeft: CoreApi['gramsLeft'] = () => stub('gramsLeft');
export const plan: CoreApi['plan'] = () => stub('plan');

/** The one CoreApi object the data layer and the planner worker use. */
export const core: CoreApi = {
  defaultCurve,
  estimateRoastDate,
  ageDays,
  freshnessFactor,
  dayWeight,
  gramsLeft,
  plan,
};
