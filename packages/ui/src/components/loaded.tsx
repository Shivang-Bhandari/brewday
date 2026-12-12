/*
 * Loaded: the loading pattern every screen uses with the data hooks. Data hooks return
 * undefined while loading. Loaded shows `fallback` until `value` is defined, then calls
 * `children` with the value, so a screen never shows an empty state while data loads.
 *
 *   <Loaded value={bags} fallback={<Loading />}>
 *     {(bags) => (bags.length ? <BagList bags={bags} /> : <EmptyState ... />)}
 *   </Loaded>
 *
 * Only undefined counts as loading: null, 0, '' and [] are real values.
 */
import type { ReactNode } from 'react';

export interface LoadedProps<T> {
  value: T | undefined;
  fallback: ReactNode;
  children: (value: T) => ReactNode;
}

export function Loaded<T>({ value, fallback, children }: LoadedProps<T>) {
  return <>{value === undefined ? fallback : children(value)}</>;
}
