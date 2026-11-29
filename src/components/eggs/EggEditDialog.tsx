import { ShellCountsEditor } from './ShellColors';
import { ShellTraitsEditor } from './ShellTraitsEditor';
import { useEggShellDetails } from '@/hooks/useEggShellDetails';
import type { EggShellDetails } from '@/lib/eggColors';
import { useState } from 'react';
import type { EggLog } from '@/lib/api';
import { todayLocal } from '@/lib/datetime';
import { eggLogValidationError } from '@/lib/eggLogValidation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface EggEditDialogProps {
  entry: EggLog;
  isPending: boolean;
  error: string | null;
  onSave: (data: EggShellDetails & { date: string; count: number }) => void;
  onClose: () => void;
}

export function EggEditDialog({ entry, isPending, error, onSave, onClose }: EggEditDialogProps) {
  const [date, setDate] = useState(entry.date);
  const shell = useEggShellDetails(entry);
  const { count, colors } = shell;
  const validationError = eggLogValidationError(date, count) ?? shell.error;

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !isPending) onClose(); }}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ändra äggregistrering</DialogTitle>
          <DialogDescription>Rätta datum, antal eller skalets egenskaper för plocket från {entry.date}.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          if (!isPending && !validationError) onSave({ date, count, ...shell.fieldsForSave() });
        }}>
          <div className="space-y-1.5">
            <label htmlFor="edit-egg-date" className="text-sm font-medium">Datum</label>
            <Input id="edit-egg-date" type="date" value={date} max={todayLocal()} required disabled={isPending} onChange={(event) => setDate(event.target.value)} />
          </div>
          <Button type="button" variant="outline" disabled={isPending} aria-pressed={colors !== null} onClick={shell.toggleColors}>
            {colors === null ? 'Ange antal per äggfärg' : 'Ta bort färgfördelningen'}
          </Button>
          {colors !== null ? (
            <ShellCountsEditor distribute={!entry.shell_colors || !Object.keys(entry.shell_colors).length}
              counts={colors} onChange={shell.setColors} disabled={isPending} />
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="edit-egg-count" className="text-sm font-medium">Antal ägg</label>
              <Input id="edit-egg-count" type="number" inputMode="numeric" min={0} step={1}
                value={Number.isNaN(count) ? '' : count} required disabled={isPending}
                onChange={event => shell.setPlainCount(event.target.valueAsNumber)} />
            </div>
          )}
          <ShellTraitsEditor colors={shell.countsByColor} traits={shell.traits} onChange={shell.setTraits} disabled={isPending} />
          {(validationError || error) && <p role="alert" className="text-sm text-destructive">{validationError || error}</p>}
          <div className="flex gap-2">
            <Button type="submit" className="flex-1" disabled={isPending || !!validationError}>{isPending ? 'Sparar…' : 'Spara ändringar'}</Button>
            <Button type="button" variant="outline" disabled={isPending} onClick={onClose}>Avbryt</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
