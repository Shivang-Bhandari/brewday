import { CupIcon } from '@brewday/ui/components/icons';

/** Shown while settings load, before the onboarding guard can decide where to go. */
export function Splash() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg p-4 text-text">
      <CupIcon size={48} />
      <h1 className="font-display text-display-xl text-text">Brewday</h1>
      <p role="status" className="sr-only">
        Opening Brewday
      </p>
    </main>
  );
}
