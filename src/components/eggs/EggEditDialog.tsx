import { ShellCountsEditor } from './ShellColors';
import {colorTotal,type ShellCounts} from '@/lib/eggColors';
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
  onSave: (data: { date: string; count: number; shell_colors?: ShellCounts }) => void;
  onClose: () => void;
}

export function EggEditDialog({ entry, isPending, error, onSave, onClose }: EggEditDialogProps) {
  const [date, setDate] = useState(entry.date);
  const [plainCount, setCount] = useState(String(entry.count));
  const [colors,setColors]=useState<ShellCounts|null>(entry.shell_colors && Object.keys(entry.shell_colors).length ? entry.shell_colors : null);
  const count=colors===null?plainCount:String(colorTotal(colors));
  const validationError = eggLogValidationError(date, count.trim() === '' ? NaN : Number(count));

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !isPending) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Ändra äggregistrering</DialogTitle>
          <DialogDescription>Rätta datum eller antal för registreringen från {entry.date}.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          if (!isPending && !validationError) onSave({ date, count: Number(count), ...(colors!==null ? {shell_colors:colors} : entry.shell_colors ? {shell_colors:{}} : {}) });
        }}>
          <div className="space-y-1.5">
            <label htmlFor="edit-egg-date" className="text-sm font-medium">Datum</label>
            <Input id="edit-egg-date" type="date" value={date} max={todayLocal()} required disabled={isPending} onChange={(event) => setDate(event.target.value)} />
          </div>
          <Button type="button" variant="outline" disabled={isPending} onClick={()=>{
            if(colors===null)setColors(Number(plainCount)>0?{unknown:Number(plainCount)}:{});
            else {setCount(String(colorTotal(colors)));setColors(null);}
          }}>{colors===null?'Ange antal per äggfärg':'Ta bort färgfördelningen'}</Button>
          {colors!==null ? <ShellCountsEditor distribute={!entry.shell_colors || Object.keys(entry.shell_colors).length===0} counts={colors} onChange={setColors} disabled={isPending}/> : <div className="space-y-1.5">
            <label htmlFor="edit-egg-count" className="text-sm font-medium">Antal ägg</label>
            <Input id="edit-egg-count" type="number" inputMode="numeric" min={0} step={1} value={count} required disabled={isPending} onChange={(event) => setCount(event.target.value)} />
          </div>}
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
