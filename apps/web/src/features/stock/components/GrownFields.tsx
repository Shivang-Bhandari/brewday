/*
 * Where a coffee was grown, in the add sheet: one drop-down in plain sight, and the estate
 * and crop only once an Indian region is chosen. When the coffee's name already says (such
 * as "Attikan Estate"), the region and estate are filled in and a line says so.
 */
import { ChipGroup } from '@brewday/ui/components/chip-group';
import { SelectField } from '@brewday/ui/components/select-field';

import type { ISODate } from '../../../contracts';
import { grownPlace, type AddBagAction, type AddBagState } from './addBagReducer';
import { HARVEST_UNKNOWN, harvestOptions, NO_REGION, REGION_OPTIONS } from './growWords';
import { TextField } from './TextField';

export interface GrownFieldsProps {
  state: AddBagState;
  dispatch: (action: AddBagAction) => void;
  today: ISODate;
}

export function GrownFields({ state, dispatch, today }: GrownFieldsProps) {
  const { region, estate, fromName } = grownPlace(state);
  return (
    <>
      <div>
        <SelectField
          label="Where it was grown"
          options={REGION_OPTIONS}
          value={region ?? NO_REGION}
          onValueChange={(value) => dispatch({ type: 'region', value })}
        />
        <p role="status" className="mt-1.5 text-footnote text-text-muted empty:hidden">
          {fromName ? "Filled in from the coffee's name. Change it if it's wrong." : ''}
        </p>
      </div>
      {region !== undefined && region !== 'elsewhere' ? (
        <>
          <TextField
            label="Estate"
            description="The farm or estate named on the bag, if there is one."
            autoComplete="off"
            value={estate}
            onValueChange={(value) => dispatch({ type: 'estate', value })}
          />
          <ChipGroup
            label="Crop"
            options={harvestOptions(today)}
            value={state.harvestYear === undefined ? HARVEST_UNKNOWN : String(state.harvestYear)}
            onValueChange={(value) =>
              dispatch({
                type: 'harvest',
                value: value === HARVEST_UNKNOWN ? undefined : Number(value),
              })
            }
          />
        </>
      ) : null}
    </>
  );
}
