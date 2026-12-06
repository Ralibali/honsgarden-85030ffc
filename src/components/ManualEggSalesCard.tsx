import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { formatSellerKr } from '@/lib/eggSalesSeller';
import { todayLocal } from '@/lib/datetime';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from '@/hooks/use-toast';
import { NotebookPen, Plus, Trash2, Wallet } from 'lucide-react';
import {
  getSyncedEggSales,
  createSyncedEggSale,
  updateSyncedEggSale,
  deleteSyncedEggSale,
} from '@/lib/syncedProductState';
import type { EggSale } from '@/lib/localProductState';

function kr(value: number) {
  return formatSellerKr(value);
}

function todayISO() {
  return todayLocal();
}

export default function ManualEggSalesCard({ startOpen = false }: { startOpen?: boolean }) {
  const qc = useQueryClient();
  const { data: journalSales = [], isLoading: loading } = useQuery({ queryKey: ['egg-sales-journal'], queryFn: getSyncedEggSales });
  const sales = useMemo(() => journalSales.filter((sale) => !sale.sourceBookingId), [journalSales]);
  const [open, setOpen] = useState(startOpen);
  const savingLock = useRef(false);
  const [saving, setSaving] = useState(false);

  const [customer, setCustomer] = useState('');
  const [eggs, setEggs] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [date, setDate] = useState(todayISO());
  const [paid, setPaid] = useState(true);
  const [note, setNote] = useState('');

  const totals = useMemo(() => {
    const total = sales.reduce((s, sale) => s + Number(sale.amount || 0), 0);
    const unpaid = sales.filter((s) => !s.paid).reduce((s, sale) => s + Number(sale.amount || 0), 0);
    const eggsSold = sales.reduce((s, sale) => s + Number(sale.eggs || 0), 0);
    return { total, unpaid, eggsSold };
  }, [sales]);

  function refreshTotals() {
    for (const key of ['egg-basket','transactions','finance']) void qc.invalidateQueries({queryKey:[key]});
  }

  function resetForm() {
    setCustomer('');
    setEggs('');
    setAmount('');
    setDate(todayISO());
    setPaid(true);
    setNote('');
  }

  async function handleAdd() {
    if (savingLock.current) return;
    const trimmedCustomer = customer.trim();
    if (!trimmedCustomer) {
      toast({ title: 'Skriv vem du sålde till', variant: 'destructive' });
      return;
    }
    const eggsNum = Number(eggs);
    const amountNum = Number(amount);
    if (!Number.isInteger(eggsNum) || eggsNum <= 0) {
      toast({ title: 'Ange ett helt antal ägg större än 0', variant: 'destructive' });
      return;
    }
    if (!amount.trim() || amountNum < 0 || !Number.isFinite(amountNum)) {
      toast({ title: 'Summan ser konstig ut', variant: 'destructive' });
      return;
    }

    savingLock.current = true;
    setSaving(true);
    try {
      const newSale = await createSyncedEggSale({
        customer: trimmedCustomer.slice(0, 100),
        eggs: eggsNum,
        amount: amountNum,
        paid,
        date,
        note: note.trim().slice(0, 500) || undefined,
      });
      qc.setQueryData<EggSale[]>(['egg-sales-journal'], (prev = []) => [newSale, ...prev]);
      refreshTotals();
      toast({ title: 'Försäljning sparad' });
      resetForm();
      setOpen(false);
    } catch (err: any) {
      toast({ title: 'Kunde inte spara', description: err?.message || 'Försök igen', variant: 'destructive' });
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  }

  async function togglePaid(sale: EggSale) {
    try {
      const updated = await updateSyncedEggSale(sale.id, { paid: !sale.paid });
      qc.setQueryData<EggSale[]>(['egg-sales-journal'], (prev = []) => prev.map((s) => (s.id === sale.id ? updated : s)));
      refreshTotals();
    } catch (err: any) {
      toast({ title: 'Kunde inte uppdatera', description: err?.message, variant: 'destructive' });
    }
  }

  async function remove(sale: EggSale) {
    if (!confirm(`Ta bort försäljningen till ${sale.customer}?`)) return;
    try {
      await deleteSyncedEggSale(sale.id);
      qc.setQueryData<EggSale[]>(['egg-sales-journal'], (prev = []) => prev.filter((s) => s.id !== sale.id));
      refreshTotals();
      toast({ title: 'Försäljning borttagen' });
    } catch (err: any) {
      toast({ title: 'Kunde inte ta bort', description: err?.message, variant: 'destructive' });
    }
  }

  return (
    <Card className="border-border/60 bg-card shadow-sm">
      <CardContent className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-serif text-foreground">Direktförsäljning</h2>
          </div>
          <Button onClick={() => setOpen((v) => !v)} className="rounded-xl gap-2">
            <Plus className="h-4 w-4" /> {open ? 'Stäng formuläret' : 'Ny försäljning'}
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border bg-card/80 p-3">
            <Wallet className="h-4 w-4 text-primary mb-1" />
            <p className="text-lg font-bold tabular-nums">{kr(totals.total)}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">Totalt</p>
          </div>
          <div className="rounded-2xl border bg-card/80 p-3">
            <p className="text-lg font-bold tabular-nums">{totals.eggsSold}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">Ägg sålda</p>
          </div>
          <div className="rounded-2xl border bg-card/80 p-3">
            <p className="text-lg font-bold tabular-nums text-warning">{kr(totals.unpaid)}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">Obetalt</p>
          </div>
        </div>

        {open && (
          <div className="rounded-2xl border bg-muted/30 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ms-customer">Kund</Label>
                <Input
                  id="ms-customer"
                  value={customer}
                  onChange={(e) => setCustomer(e.target.value)}
                  placeholder="t.ex. Anna på jobbet"
                  maxLength={100}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-date">Datum</Label>
                <Input id="ms-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-eggs">Antal ägg</Label>
                <Input
                  id="ms-eggs"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={eggs}
                  onChange={(e) => setEggs(e.target.value)}
                  placeholder="12"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-amount">Summa (kr)</Label>
                <Input
                  id="ms-amount"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="60"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ms-note">Anteckning (valfritt)</Label>
              <Textarea
                id="ms-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="t.ex. ska hämtas på fredag"
                maxLength={500}
                rows={2}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="ms-paid" checked={paid} onCheckedChange={(v) => setPaid(!!v)} />
              <Label htmlFor="ms-paid" className="cursor-pointer">Betalt</Label>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pr-20 sm:pr-0">
              <Button variant="ghost" onClick={() => { resetForm(); setOpen(false); }} disabled={saving} className="sm:w-auto">
                Avbryt
              </Button>
              <Button onClick={handleAdd} disabled={saving} className="sm:w-auto">
                {saving ? 'Sparar…' : 'Spara försäljning'}
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {loading ? (
            <p className="text-sm text-muted-foreground">Laddar…</p>
          ) : sales.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-5 text-center">
              <NotebookPen className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
              <p className="font-medium">Inga loggade försäljningar ännu</p>
              <p className="text-sm text-muted-foreground mt-1">
                Klicka på "Lägg till försäljning" för att skriva in en sälj till en kompis eller på jobbet.
              </p>
            </div>
          ) : (
            <div className="divide-y border rounded-2xl bg-background/70">
              {sales.slice(0, 30).map((sale) => (
                <div key={sale.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{sale.customer}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(sale.date).toLocaleDateString('sv-SE')} · {sale.eggs} ägg · {kr(Number(sale.amount))}
                    </p>
                    {sale.note && <p className="text-xs text-muted-foreground mt-0.5 truncate">{sale.note}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {sale.sourceBookingId ? <span className="text-xs">Från bokning · {sale.paid ? 'Betalt' : 'Obetalt'}</span> : <><button
                      onClick={() => togglePaid(sale)}
                      className={`text-[11px] px-2 py-1 rounded-full border ${sale.paid ? 'bg-primary/10 text-primary border-primary/20' : 'bg-warning/10 text-warning border-warning/20'}`}
                    >
                      {sale.paid ? 'Betalt' : 'Obetalt'}
                    </button>
                    <Button size="icon" variant="ghost" onClick={() => remove(sale)} aria-label="Ta bort">
                      <Trash2 className="h-4 w-4" />
                    </Button></> }
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
