/*
 * The bag's freshness curve as three day counts (wave 2 brief section 4.3), each saved
 * at once, plus Reset to default. The fade floor is not shown; it stays as it is.
 */
import { Button } from '@brewday/ui/components/button';
import { NumberField } from '@brewday/ui/components/number-field';

import type { FreshnessCurve } from '../../../contracts';

export interface FreshnessEditorProps {
  curve: FreshnessCurve;
  defaultCurve: FreshnessCurve;
  onChange: (curve: FreshnessCurve) => void;
}

const MAX_DAY = 365;

export function FreshnessEditor({ curve, defaultCurve, onChange }: FreshnessEditorProps) {
  const isDefault =
    curve.restDays === defaultCurve.restDays &&
    curve.peakEndDay === defaultCurve.peakEndDay &&
    curve.fadeEndDay === defaultCurve.fadeEndDay;
  return (
    <div className="flex flex-col gap-4">
      <NumberField
        label="Rest days"
        description="Days after roasting before it is ready."
        value={curve.restDays}
        min={0}
        max={curve.peakEndDay}
        unit="days"
        onValueChange={(restDays) => onChange({ ...curve, restDays })}
      />
      <NumberField
        label="Best until day"
        description="The last day of its best days."
        value={curve.peakEndDay}
        min={curve.restDays}
        max={curve.fadeEndDay}
        unit="days"
        onValueChange={(peakEndDay) => onChange({ ...curve, peakEndDay })}
      />
      <NumberField
        label="Fades by day"
        description="By this day it has lost most of its flavour."
        value={curve.fadeEndDay}
        min={curve.peakEndDay}
        max={MAX_DAY}
        unit="days"
        onValueChange={(fadeEndDay) => onChange({ ...curve, fadeEndDay })}
      />
      <Button
        variant="secondary"
        className="self-start"
        disabled={isDefault}
        onClick={() =>
          onChange({
            ...curve,
            restDays: defaultCurve.restDays,
            peakEndDay: defaultCurve.peakEndDay,
            fadeEndDay: defaultCurve.fadeEndDay,
            floor: defaultCurve.floor,
          })
        }
      >
        Reset to default
      </Button>
    </div>
  );
}
