/**
 * DataCommands. Wave 0 stub: every command throws NotImplementedError.
 * Wave 1, package 3 implements them on Dexie (docs/briefs/wave-1.md sections 3.4 and 3.5).
 */
import { NotImplementedError } from '../contracts';
import type { DataCommands } from '../contracts';

function stub(name: keyof DataCommands): never {
  throw new NotImplementedError(`data.${name}`);
}

export const dataCommands: DataCommands = {
  addBag: () => stub('addBag'),
  updateBag: () => stub('updateBag'),
  setRanks: () => stub('setRanks'),
  logBrewed: () => stub('logBrewed'),
  undoBrewed: () => stub('undoBrewed'),
  swap: () => stub('swap'),
  rate: () => stub('rate'),
  correctGrams: () => stub('correctGrams'),
  finishBag: () => stub('finishBag'),
  setStorage: () => stub('setStorage'),
  setDayPlan: () => stub('setDayPlan'),
  setLock: () => stub('setLock'),
  updateSettings: () => stub('updateSettings'),
  upsertMethod: () => stub('upsertMethod'),
  exportAll: () => stub('exportAll'),
  requestPersistentStorage: () => stub('requestPersistentStorage'),
};
