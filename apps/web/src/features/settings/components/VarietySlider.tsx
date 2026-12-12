/*
 * Variety: a slider from "Stick with favourites" to "Mix it up", mapped to
 * settings.varietyWeight 0 to 1 in tenths. The kit has no slider yet, so this lives here
 * (a kit candidate). A native range input, so keyboard and screen readers work as usual.
 */
import { useId, useState } from 'react';

export interface VarietySliderProps {
  value: number;
  onValueChange: (value: number) => void;
}

export const FAVOURITES_LABEL = 'Stick with favourites';
export const MIX_LABEL = 'Mix it up';

export function varietyText(value: number): string {
  const tenths = Math.round(value * 10);
  if (tenths <= 0) return FAVOURITES_LABEL;
  if (tenths >= 10) return MIX_LABEL;
  const lean =
    tenths < 5 ? 'closer to favourites' : tenths > 5 ? 'closer to mixing it up' : 'in between';
  return `${tenths} of 10, ${lean}`;
}

export function VarietySlider({ value, onValueChange }: VarietySliderProps) {
  const id = useId();
  const hintId = useId();
  const [draft, setDraft] = useState(Math.round(value * 10));
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(Math.round(value * 10));
  }
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-subhead font-semibold text-text">
        Variety
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={10}
        step={1}
        value={draft}
        aria-valuetext={varietyText(draft / 10)}
        aria-describedby={hintId}
        onChange={(e) => {
          const tenths = Number(e.target.value);
          setDraft(tenths);
          onValueChange(tenths / 10);
        }}
        className="min-h-11 w-full cursor-pointer accent-accent"
      />
      <div id={hintId} className="flex justify-between text-footnote text-text-muted">
        <span>{FAVOURITES_LABEL}</span>
        <span>{MIX_LABEL}</span>
      </div>
    </div>
  );
}
