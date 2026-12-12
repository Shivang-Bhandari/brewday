/*
 * Add or edit a brew method: its name and its hands-on minutes. Saves with upsertMethod.
 * The sheet keeps only what is being typed; it starts from the method each time it opens.
 */
import { useRef, useState } from 'react';

import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { NumberField } from '@brewday/ui/components/number-field';
import { Sheet } from '@brewday/ui/components/sheet';

import type { BrewMethod } from '../../../contracts';
import { TextField } from './TextField';

export const NEW_METHOD_MINUTES = 5;

export interface MethodSheetProps {
  /** The method to edit, or null to add a new one. */
  method: BrewMethod | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (input: { id?: string; name: string; minutes: number }) => Promise<boolean>;
}

export function MethodSheet({ method, open, onOpenChange, onSave }: MethodSheetProps) {
  const [name, setName] = useState(method?.name ?? '');
  const [minutes, setMinutes] = useState(method?.minutes ?? NEW_METHOD_MINUTES);
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState(false);
  const [source, setSource] = useState<{ method: BrewMethod | null; open: boolean }>({
    method,
    open,
  });
  const nameRef = useRef<HTMLInputElement>(null);
  // Start from the method each time the sheet opens or the method changes.
  if (source.method !== method || source.open !== open) {
    setSource({ method, open });
    if (open) {
      setName(method?.name ?? '');
      setMinutes(method?.minutes ?? NEW_METHOD_MINUTES);
      setTried(false);
      setFailed(false);
    }
  }

  const nameError = tried && name.trim() === '' ? 'Give the method a name.' : undefined;

  const save = async () => {
    setTried(true);
    if (name.trim() === '') {
      nameRef.current?.focus();
      return;
    }
    const ok = await onSave({ ...(method ? { id: method.id } : {}), name: name.trim(), minutes });
    if (ok) onOpenChange(false);
    else setFailed(true);
  };

  return (
    <Sheet
      title={method ? `Edit ${method.name}` : 'Add a method'}
      open={open}
      onOpenChange={onOpenChange}
      footer={
        <Button variant="primary" fullWidth onClick={() => void save()}>
          Save method
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        {failed ? (
          <Banner tone="warning" live>
            The method was not saved. Please try again.
          </Banner>
        ) : null}
        <TextField
          ref={nameRef}
          label="Method name"
          required
          autoComplete="off"
          value={name}
          onValueChange={setName}
          error={nameError}
        />
        <NumberField
          label="Hands-on minutes"
          value={minutes}
          onValueChange={setMinutes}
          min={1}
          max={60}
          unit="min"
          unitLabel="minutes"
        />
      </div>
    </Sheet>
  );
}
