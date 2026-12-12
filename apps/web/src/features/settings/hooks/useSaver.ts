/**
 * Runs a data command and remembers whether the last one failed, so the screen can show
 * one calm banner instead of losing the change silently.
 */
import { useCallback, useState } from 'react';

export function useSaver(): {
  run: (write: () => Promise<unknown>) => Promise<boolean>;
  failed: boolean;
} {
  const [failed, setFailed] = useState(false);
  const run = useCallback(async (write: () => Promise<unknown>) => {
    try {
      await write();
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }, []);
  return { run, failed };
}
