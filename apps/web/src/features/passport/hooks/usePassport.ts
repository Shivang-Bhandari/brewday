/*
 * The bags and the brewed cups behind the passport. Undefined until everything has loaded.
 */
import { brewedCups, type Cup } from '../../../core';
import { diffDays, todayLocal, type Bag, type ISODate } from '../../../contracts';
import { usePassportDeps } from './deps';

export interface PassportData {
  bags: Bag[];
  cups: Cup[];
}

export function usePassport(): PassportData | undefined {
  const { useBags, useLog, useDayPlans, now } = usePassportDeps();
  const bags = useBags();
  const log = useLog();
  const today = todayLocal(now());
  // Every day from the first brew to the last, so each cup knows how hard its day was.
  let first: ISODate = today;
  let last: ISODate = today;
  for (const e of log ?? []) {
    if (e.type !== 'brewed') continue;
    if (e.date < first) first = e.date;
    if (e.date > last) last = e.date;
  }
  const count = log ? diffDays(last, first) + 1 : 0;
  const days = useDayPlans(first, count);
  // While the range changes, the previous range's days may still be showing; wait for ours.
  if (!bags || !log || !days || days.length !== count || days[0]?.date !== first) return undefined;
  return { bags, cups: brewedCups(log, days) };
}
