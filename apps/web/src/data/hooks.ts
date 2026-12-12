/**
 * DataHooks. Wave 0 stub: every hook throws NotImplementedError.
 * Wave 1, package 3 makes each one a thin useLiveQuery call that returns
 * undefined while loading (docs/briefs/wave-1.md section 3.7).
 */
import { NotImplementedError } from '../contracts';
import type { DataHooks } from '../contracts';

function stub(name: keyof DataHooks): never {
  throw new NotImplementedError(`data.${name}`);
}

export const dataHooks: DataHooks = {
  useSettings: () => stub('useSettings'),
  useBags: () => stub('useBags'),
  useBag: () => stub('useBag'),
  useBagStates: () => stub('useBagStates'),
  useMethods: () => stub('useMethods'),
  useDayPlans: () => stub('useDayPlans'),
  useAssignments: () => stub('useAssignments'),
  useWarnings: () => stub('useWarnings'),
  useLog: () => stub('useLog'),
};
