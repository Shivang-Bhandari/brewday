import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { useState, useSyncExternalStore } from 'react';

import type { UpdatePrompt } from './updatePrompt';

/**
 * "A new version is ready", with a Reload button, shown only while an update waits.
 * Quiet on purpose: it never interrupts, and the person chooses when to reload.
 */
export function UpdateBanner({ prompt }: { prompt: UpdatePrompt }) {
  const waiting = useSyncExternalStore(prompt.subscribe, prompt.getSnapshot, () => false);
  const [reloading, setReloading] = useState(false);
  if (!waiting) return null;

  const reload = () => {
    setReloading(true);
    prompt.reload().catch(() => setReloading(false));
  };

  return (
    <aside
      aria-label="App update"
      className="mx-auto max-w-lg px-4 pt-[calc(env(safe-area-inset-top)+8px)]"
    >
      <Banner
        live
        action={
          <Button variant="secondary" disabled={reloading} onClick={reload}>
            Reload
          </Button>
        }
      >
        A new version is ready
      </Banner>
    </aside>
  );
}
