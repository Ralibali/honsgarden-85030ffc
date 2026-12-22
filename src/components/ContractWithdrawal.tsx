import { useEffect, useRef, useState, type FormEvent } from 'react';

const product = 'Hönsgården Premium';
const contact = 'info@auroramedia.se';

function save(text: string, id: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'receipt-' + id + '.txt';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export default function ContractWithdrawal({ en = false }: { en?: boolean }) {
  const copy = (sv: string, english: string) => en ? english : sv;
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const reveal = () => {
      if (window.location.hash === '#angra-avtal' && panel.current) {
        panel.current.open = true;
        panel.current.scrollIntoView?.({ block: 'start' });
      }
    };
    reveal();
    window.addEventListener('hashchange', reveal);
    return () => window.removeEventListener('hashchange', reveal);
  }, []);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [receipt, setReceipt] = useState<{ id: string; receipt: string } | null>(null);
  const pending = useRef(false);
  const retry = useRef<{ input: string; id: string } | null>(null);
  const [name, setName] = useState('');
  const [agreement, setAgreement] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !confirmed || !name.trim() || !agreement.trim()) return;
    pending.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const language = en ? 'en' : 'sv';
      const input = JSON.stringify([name.trim(), agreement.trim(), language]);
      if (retry.current?.input !== input) retry.current = { input, id: crypto.randomUUID() };
      const id = retry.current.id;
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase.functions.invoke('web-withdrawal', {
        body: { id, name: name.trim(), agreement: agreement.trim(), product, language, confirmed, format: 'text-file' },
      });
      if (error || data?.received !== true || data.id !== id || typeof data.receivedAt !== 'string'
        || !Number.isFinite(Date.parse(data.receivedAt))
        || new Date(data.receivedAt).toISOString() !== data.receivedAt
        || typeof data.receipt !== 'string') throw new Error();
      const lines = data.receipt.split('\n');
      const statement = copy('Jag frånträder härmed avtalet om ', 'I hereby withdraw from the agreement for ')
        + product + '. ' + agreement.trim();
      if (lines.length !== 7 ||
          lines[0] !== copy('Mottagningsbevis för ångermeddelande', 'Acknowledgement of withdrawal') ||
          lines[1] !== 'Aurora Media AB · honsgarden.se' ||
          lines[2] !== copy('Mottaget (UTC) ', 'Received (UTC) ') + data.receivedAt ||
          lines[3] !== copy('Referens ', 'Reference ') + id ||
          lines[4] !== copy('Namn ', 'Name ') + name.trim() ||
          lines[5] !== statement ||
          lines[6] !== copy('Vi har tagit emot meddelandet. Eventuell återbetalning hanteras separat.',
            'This confirms receipt of your notice. Any refund is processed separately.')) throw new Error();
      setReceipt({ id, receipt: data.receipt });
      // Some mobile browsers block automated downloads. Keep an explicit download link.
      try { save(data.receipt, id); } catch { /* The full receipt remains printable. */ }
    } catch { setFailed(true); }
    finally { setBusy(false); pending.current = false; }
  }

  return (
    <details ref={panel} id="angra-avtal" className="not-prose my-5 scroll-mt-24 rounded-xl border border-border bg-card p-4 text-left text-base text-foreground">
      <summary className="cursor-pointer py-2 font-semibold underline underline-offset-4">
        {copy('Ångra avtal här', 'Withdraw from contract here')} · {product}
      </summary>
      {receipt ? (
        <div className="space-y-3" role="status">
          <p className="whitespace-pre-line break-words [overflow-wrap:anywhere]">{receipt.receipt}</p>
          <button type="button" className="min-h-11 underline" onClick={() => save(receipt.receipt, receipt.id)}>
            {copy('Hämta mottagningsbevis igen (.txt)', 'Download receipt again (.txt)')}
          </button>
          <button type="button" className="block min-h-11 underline" onClick={() => window.print()}>
            {copy('Skriv ut eller spara som PDF', 'Print or save as PDF')}
          </button>
          <button type="button" className="block min-h-11 underline" onClick={() => {
            retry.current = null; setName(''); setAgreement(''); setConfirmed(false); setReceipt(null);
          }}>{copy('Gå vidare till ett annat avtal', 'Withdraw from another contract')}</button>
        </div>
      ) : (
        <form className="space-y-4 py-2" onSubmit={submit}>
          <p>{copy('För köp på webben. Ange vilket köp du ångrar. Du behöver inte ange något skäl.',
            'For web purchases. Identify your contract. You do not need to give a reason.')}</p>
          <label className="block">{copy('Ditt namn', 'Your name')}
            <input required autoComplete="name" disabled={busy} maxLength={120} value={name}
              onChange={event => { setName(event.target.value); setConfirmed(false); }}
              className="mt-1 block min-h-11 w-full rounded-md border bg-background px-3" />
          </label>
          <label className="block">{copy('Vilket avtal gäller det?', 'Which contract?')}
            <span className="block text-sm">{copy(
              'Ange till exempel ordernummer eller köpdatum och e-postadressen vid köpet. Utelämna kortuppgifter och känslig information.',
              'For example, enter an order number or purchase date and the email used at checkout. Omit payment details and sensitive information.')}</span>
            <input required disabled={busy} autoComplete="off" maxLength={240} value={agreement}
              onChange={event => { setAgreement(event.target.value); setConfirmed(false); }}
              className="mt-1 block min-h-11 w-full rounded-md border bg-background px-3" />
          </label>
          <p className="text-sm">{copy('Aurora Media AB använder uppgifterna för att ta emot, utreda och dokumentera din begäran.',
            'Aurora Media AB uses this information to receive, handle and document your request.')} <a href="/integritet" className="underline">{copy('Om personuppgifter', 'Privacy')}</a></p>
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={confirmed} required disabled={busy}
              onChange={event => setConfirmed(event.target.checked)} />
            <span>{copy('Jag vill ha mottagningsbeviset direkt som en textfil (.txt) på den här enheten.',
              'Send my receipt directly to this device as a text file (.txt).')}</span>
          </label>
          <button type="submit" className="min-h-11 w-full rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60"
            disabled={busy || !confirmed || !name.trim() || !agreement.trim()}>
            {busy ? copy('Skickar…', 'Sending…') : copy('Bekräfta att jag ångrar avtalet', 'Confirm withdrawal')}
          </button>
          {failed && <p role="alert">{copy('Vi kunde inte bekräfta mottagandet. Försök igen med samma uppgifter eller mejla oss direkt.',
            'We could not confirm receipt. Retry with the same details or email us directly.')}</p>}
        </form>
      )}
      <p className="mt-3 text-sm">{copy('Du kan också mejla', 'You can also email')}{' '}
        <a className="underline" href={'mailto:' + contact}>{contact}</a>.{' '}
        <a className="underline" href="https://publikationer.konsumentverket.se/kontrakt-och-mallar/angerblankett" target="_blank" rel="noreferrer">
          {copy('Konsumentverkets ångerblankett', 'Standard withdrawal form (Swedish)')}
        </a>
      </p>
    </details>
  );
}
