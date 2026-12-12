/*
 * Correct grams (wave 2 brief section 4.3): set how much is really left, for when the
 * scale and the log disagree. Saves with correctGrams.
 */
import { useState } from 'react';

import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { NumberField } from '@brewday/ui/components/number-field';
import { Sheet } from '@brewday/ui/components/sheet';

export interface CorrectGramsSheetProps {
  bagName: string;
  gramsLeft: number;
  gramsTotal: number;
  onSave: (gramsLeft: number) => Promise<boolean>;
}

export function CorrectGramsSheet({
  bagName,
  gramsLeft,
  gramsTotal,
  onSave,
}: CorrectGramsSheetProps) {
  const [open, setOpen] = useState(false);
  const [grams, setGrams] = useState(gramsLeft);
  const [failed, setFailed] = useState(false);

  const onOpenChange = (next: boolean) => {
    if (next) {
      setGrams(gramsLeft);
      setFailed(false);
    }
    setOpen(next);
  };

  const save = async () => {
    const ok = await onSave(grams);
    if (ok) setOpen(false);
    else setFailed(true);
  };

  return (
    <Sheet
      title="Correct grams"
      description={`How much of ${bagName} is left? Weigh the bag if you can.`}
      open={open}
      onOpenChange={onOpenChange}
      trigger={<Button variant="secondary">Correct grams</Button>}
      footer={
        <Button variant="primary" fullWidth onClick={() => void save()}>
          Save grams
        </Button>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {failed ? (
          <Banner tone="warning" live>
            The grams were not saved. Please try again.
          </Banner>
        ) : null}
        <NumberField
          label="Grams left"
          value={grams}
          onValueChange={setGrams}
          min={0}
          max={Math.max(gramsTotal, gramsLeft)}
          step={1}
          unit="g"
          unitLabel="grams"
        />
      </div>
    </Sheet>
  );
}
