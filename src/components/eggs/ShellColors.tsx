import { useState } from 'react';
import { shellColors, colorTotal, type ShellCounts } from '@/lib/eggColors';

export function HenShellSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm font-medium">
      Vanlig äggfärg
      <select
        className="mt-1.5 w-full rounded-xl border bg-background p-2"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Ingen angiven</option>
        {shellColors
          .filter(([key]) => key !== 'unknown')
          .map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
      </select>
    </label>
  );
}

export function ShellCountsEditor({
  counts,
  onChange,
  disabled,
  distribute = false,
}: {
  distribute?: boolean;
  counts: ShellCounts;
  onChange: (next: ShellCounts) => void;
  disabled: boolean;
}) {
  const [allocateRemaining, setAllocateRemaining] = useState(distribute);
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="font-medium">Antal ägg per färg</legend>
      {allocateRemaining && !!counts.unknown && (
        <p className="text-xs text-muted-foreground">
          {counts.unknown} ägg återstår att färgbestämma.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {shellColors.map(([key, label, swatch]) => (
          <label key={key} className="rounded-xl border p-2 text-sm">
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className="h-4 w-3 rounded-[50%] border"
                style={{ backgroundColor: swatch }}
              />
              {label}
            </span>
            <input
              type="number"
              min="0"
              max="99999"
              step="1"
              inputMode="numeric"
              placeholder="0"
              value={counts[key] ?? ''}
              className="mt-1 w-full rounded-md border bg-background px-2 py-1 text-base"
              onChange={(e) => {
                const n = Number(e.target.value);
                if (!Number.isInteger(n) || n < 0 || n > 99999) return;
                const next = { ...counts };
                if (n) next[key] = n;
                else delete next[key];
                if (key === 'unknown') setAllocateRemaining(false);
                else if (
                  allocateRemaining &&
                  counts.unknown &&
                  n > (counts[key] || 0)
                ) {
                  const rest = Math.max(
                    0,
                    counts.unknown - n + (counts[key] || 0)
                  );
                  if (rest) next.unknown = rest;
                  else delete next.unknown;
                }
                onChange(next);
              }}
            />
          </label>
        ))}
      </div>
      <p aria-live="polite" className="font-medium">
        Totalt {colorTotal(counts)} ägg
      </p>
    </fieldset>
  );
}
