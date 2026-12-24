/*
 * Which passport to show: the person's own, or the sample one. It opens on the samples
 * until there is a real stamp, then on the person's own. `?show=mine` or `?show=samples`
 * in the address overrides that, so the choice holds from the passport to a region and back.
 * The two are never mixed.
 */
import { useLocation, useSearchParams } from 'react-router';

import { regionStamps } from '../../../core';
import { todayLocal } from '../../../contracts';
import { samplePassport, SAMPLES_ON } from '../samples';
import { usePassportDeps } from './deps';
import { usePassport, type PassportData } from './usePassport';

export interface PassportView {
  data: PassportData;
  /** True when `data` is made up. Every screen says so, and nothing may be saved from it. */
  sample: boolean;
  /** Switches between the two. Undefined when samples are turned off. */
  toggle: (() => void) | undefined;
}

/** The view, undefined while loading, and the query to put on links so the choice carries over. */
export function usePassportView(): { view: PassportView | undefined; search: string } {
  const { now } = usePassportDeps();
  const mine = usePassport();
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  if (!mine) return { view: undefined, search };
  if (!SAMPLES_ON) return { view: { data: mine, sample: false, toggle: undefined }, search };

  const show = params.get('show');
  const sample =
    show === 'samples' || (show !== 'mine' && regionStamps(mine.bags, mine.cups).length === 0);
  return {
    view: {
      data: sample ? samplePassport(todayLocal(now())) : mine,
      sample,
      toggle: () => setParams({ show: sample ? 'mine' : 'samples' }, { replace: true }),
    },
    search,
  };
}
