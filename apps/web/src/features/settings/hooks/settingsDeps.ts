/*
 * What the settings screen needs from the data layer and the browser, in one context so
 * tests can pass their own. The app uses the real data layer (the default value).
 */
import { createContext, useContext } from 'react';

import type { DataCommands, DataHooks } from '../../../contracts';
import { data } from '../../../data';
import { downloadBlob } from '../components/download';

export interface SettingsDeps {
  useSettings: DataHooks['useSettings'];
  useMethods: DataHooks['useMethods'];
  updateSettings: DataCommands['updateSettings'];
  upsertMethod: DataCommands['upsertMethod'];
  exportAll: DataCommands['exportAll'];
  requestPersistentStorage: DataCommands['requestPersistentStorage'];
  /** Whether the browser already keeps this site's data; undefined when it cannot say. */
  checkPersisted: () => Promise<boolean | undefined>;
  /** Saves a file to the device. */
  download: (blob: Blob, fileName: string) => void;
  /** The build's version, or undefined when the build did not set one. */
  appVersion: string | undefined;
  now: () => Date;
}

/** navigator.storage.persisted(), where the browser has it. Reads no app data. */
export async function browserPersisted(): Promise<boolean | undefined> {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
  if (!storage || typeof storage.persisted !== 'function') return undefined;
  try {
    return await storage.persisted();
  } catch {
    return undefined;
  }
}

function buildVersion(): string | undefined {
  const v: unknown = import.meta.env.VITE_APP_VERSION;
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
}

export const defaultSettingsDeps: SettingsDeps = {
  useSettings: data.useSettings,
  useMethods: data.useMethods,
  updateSettings: data.updateSettings,
  upsertMethod: data.upsertMethod,
  exportAll: data.exportAll,
  requestPersistentStorage: data.requestPersistentStorage,
  checkPersisted: browserPersisted,
  download: downloadBlob,
  appVersion: buildVersion(),
  now: () => new Date(),
};

export const SettingsDepsContext = createContext<SettingsDeps>(defaultSettingsDeps);

export function useSettingsDeps(): SettingsDeps {
  return useContext(SettingsDepsContext);
}
