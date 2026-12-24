/*
 * Says plainly when the passport shows made-up coffees, with one button to switch. The
 * button stays in place when pressed (only its words change), so focus stays on it.
 */
import { Button } from '@brewday/ui/components/button';
import { cn } from '@brewday/ui/lib/utils';

export interface SampleNoticeProps {
  sample: boolean;
  onToggle: () => void;
}

export function SampleNotice({ sample, onToggle }: SampleNoticeProps) {
  return (
    <div
      className={cn(
        sample && 'flex flex-col items-start gap-3 rounded-lg border border-border bg-surface p-4',
      )}
    >
      <div role="status">
        {sample ? (
          <p className="text-body">
            <strong className="font-semibold">These are sample coffees.</strong> They show how a
            passport fills up, and they aren't in your beans or your plan.
          </p>
        ) : null}
      </div>
      <Button
        variant={sample ? 'secondary' : 'quiet'}
        className={cn(!sample && 'px-1')}
        onClick={onToggle}
      >
        {sample ? 'Show my passport' : 'Show sample coffees'}
      </Button>
    </div>
  );
}
