import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { FarmToolsFunctions } from '@/integrations/supabase/farmTools';
import { selectAll } from '@/lib/selectAll';
import { Field, controlClass, useFarmAction } from '@/components/farm/Fields';
import { Button } from '@/components/ui/button';

type Lot = Omit<FarmToolsFunctions['my_basket_withdrawals']['Returns'][number], 'kind'> & { kind: string };

function WithdrawalRow({ lot }: { lot: Lot }) {
  const [value, setValue] = useState(lot.held?.toString() ?? '');
  const action = useFarmAction();
  const client = useQueryClient();
  const refresh = () =>
    Promise.all(
      ['withdrawal-lots', 'egg-basket', 'public-basket-packs'].map((key) =>
        client.invalidateQueries({ queryKey: [key] })
      )
    );
  return (
    <li className="space-y-2 rounded-xl border bg-background p-3">
      <p>
        <time dateTime={lot.day}>{lot.day}</time> · {lot.eggs} plockade ·{' '}
        {lot.held === null ? 'väntar på kontroll' : `${lot.held} avskilda`}
      </p>
      <p className="text-xs text-muted-foreground">
        {lot.source} · Inlagt{' '}
        {new Date(lot.logged_at).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })}
      </p>
      {lot.kind === 'mixed' && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void action.perform(async () => {
              const number = Number(value);
              if (value === '' || !Number.isInteger(number) || number < 0 || number > lot.eggs)
                throw new Error('Kontrollera antalet avskilda ägg.');
              const { error } = await supabase.rpc('confirm_egg_withdrawal', {
                p_log: lot.log_id,
                p_revision: lot.revision,
                p_held: number,
              });
              if (error) {
                await refresh();
                throw error;
              }
              await refresh();
              return 'Fördelningen är sparad.';
            });
          }}
        >
          <Field title="Hur många har du avskilt?">
            <input
              className={controlClass}
              type="number"
              inputMode="numeric"
              min={0}
              max={lot.eggs}
              step={1}
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </Field>
          <Button variant="outline" disabled={action.pending || value === '' || Number(value) === lot.held}>
            Bekräfta antal
          </Button>
        </form>
      )}
      {action.message && <p role="status">{action.message}</p>}
    </li>
  );
}

export default function BasketWithdrawalList({ held, pending }: { held: number; pending: number }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(10);
  const lots = useQuery({
    queryKey: ['withdrawal-lots'],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await selectAll<Lot>(() =>
        supabase
          .rpc('my_basket_withdrawals')
          .order('held', { nullsFirst: true })
          .order('day', { ascending: false })
          .order('log_id')
      );
      if (error) throw error;
      return data ?? [];
    },
  });
  return (
    <section className="rounded-xl border p-3 text-sm">
      <button
        type="button"
        aria-expanded={open}
        className="text-left font-medium underline"
        onClick={() => setOpen(!open)}
      >
        Karens · {held} avskilda ägg · {pending} väntar på kontroll
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <p>
            Plock med blandat ursprung eller ändrade journaluppgifter hålls undan tills du har kontrollerat
            dem. Bekräfta hur många du har avskilt. Resten läggs tillbaka i det säljbara saldot.
          </p>
          {lots.isPending ? (
            <p role="status">Hämtar plocken…</p>
          ) : lots.isError ? (
            <button className="underline" onClick={() => void lots.refetch()}>
              Kunde inte hämta plocken. Försök igen
            </button>
          ) : !lots.data?.length ? (
            <p>Inga plock berörs av registrerad karens under korgens period.</p>
          ) : (
            <>
              <ul className="space-y-2">
                {lots.data.slice(0, limit).map((lot) => (
                  <WithdrawalRow key={lot.log_id + lot.revision} lot={lot} />
                ))}
              </ul>
              {lots.data.length > limit && (
                <Button variant="outline" onClick={() => setLimit(limit + 10)}>
                  Visa fler plock
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
