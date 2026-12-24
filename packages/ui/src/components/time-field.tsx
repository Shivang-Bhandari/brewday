/*
 * TimeField: a NumberField for a brew time, shown and typed as minutes and seconds ("2:30").
 * The steppers and arrow keys move by 30 seconds; any time to the second can be typed.
 * Takes and gives minutes, which may hold part of one (2.5 is 2:30).
 */
import { clock, parseClock, spokenTime, toSeconds } from '../lib/duration';
import { NumberField } from './number-field';

export interface TimeFieldProps {
  label: string;
  minutes: number;
  onMinutesChange: (minutes: number) => void;
  /** Shortest time, in minutes. */
  min: number;
  /** Longest time, in minutes. */
  max: number;
  description?: string;
}

export function TimeField({ minutes, onMinutesChange, min, max, ...rest }: TimeFieldProps) {
  return (
    <NumberField
      {...rest}
      value={toSeconds(minutes)}
      onValueChange={(seconds) => onMinutesChange(seconds / 60)}
      min={toSeconds(min)}
      max={toSeconds(max)}
      step={30}
      unit="min"
      format={clock}
      parse={parseClock}
      valueText={(seconds) => spokenTime(seconds / 60)}
    />
  );
}
