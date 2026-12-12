/*
 * Step 3, rank them: put the coffees in order of preference with the kit's SortableList
 * (drag, keyboard, or the Move up and Move down buttons). Nothing is saved yet.
 */
import { Button } from '@brewday/ui/components/button';
import { SortableList } from '@brewday/ui/components/sortable-list';

import { StepLayout } from '../components/StepLayout';
import { useFlow } from '../hooks/flowContext';

export function RankStep() {
  const { state, dispatch, moved } = useFlow();
  return (
    <StepLayout
      stepNumber={3}
      title="Rank them"
      intro="Put the one you like most at the top. Brewday leans towards your favourites."
      focusOnMount={moved}
    >
      <SortableList
        label="Your coffees, favourite first"
        items={state.draftBags.map((b) => ({ id: b.key, label: b.name }))}
        onReorder={(orderedKeys) => dispatch({ type: 'REORDER', orderedKeys })}
      />
      <div className="mt-2 flex flex-col gap-2">
        <Button variant="primary" fullWidth onClick={() => dispatch({ type: 'NEXT' })}>
          Next
        </Button>
        <Button variant="quiet" onClick={() => dispatch({ type: 'BACK' })}>
          Back
        </Button>
      </div>
    </StepLayout>
  );
}
