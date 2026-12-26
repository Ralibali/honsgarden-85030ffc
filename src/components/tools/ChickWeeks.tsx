import { useState } from 'react';
import { Input } from '@/components/ui/input';
import ContentSources from '@/components/content/ContentSources';
import { addDaysIso } from '@/lib/isoDay';
import { todayLocal } from '@/lib/datetime';
import { chickWeek } from '@/lib/tools/hatchResults';
import { hatchTools } from '@/data/hatchTools.mjs';
import { trackEvent } from '@/lib/analytics';
import SaveToolResult from './SaveToolResult';

const weeks = [
  [
    'Första dagarna',
    'Se hur kycklingarna fördelar sig kring värmen och om alla hittar till vatten och foder. Notera antalet i kullen.',
  ],
  ['Dun och fjädrar', 'Fotografera vingarna och jämför med kläckdagen. Var börjar nya fjädrar synas?'],
  [
    'Plats i gruppen',
    'Följ hur kycklingarna rör sig mellan viloplatsen, fodret och vattnet. Kommer även de minsta fram?',
  ],
  ['Tillväxt', 'Jämför storlek och fjäderdräkt med tidigare veckor. Följ samma individer vid varje vägning.'],
  [
    'Underlaget',
    'Titta efter fukt nära vattnet. Notera hur ströet håller sig mellan bytena i takt med att gruppen växer.',
  ],
  [
    'Vila och aktivitet',
    'Se var kycklingarna vilar och vilka delar av utrymmet de använder. Har fördelningen ändrats?',
  ],
  [
    'Utrymme vid maten',
    'Se om det blir trångt när flera äter samtidigt. Notera förändringar sedan vecka tre.',
  ],
  [
    'Kullens utveckling',
    'Jämför första fotot med dagens. Sammanfatta antal, tillväxt, fjäderdräkt och vilka individer du vill fortsätta följa.',
  ],
];

export default function ChickWeeks() {
  const [day, setDay] = useState('');
  const week = day >= '1900-01-01' ? chickWeek(day, todayLocal()) : null;
  const activity = week && weeks[week - 1];
  return (
    <>
      <label className="block text-sm font-medium">
        Kläckdag
        <Input
          type="date"
          value={day}
          min="1900-01-01"
          max={todayLocal()}
          className="mt-2 text-base max-w-xs h-12"
          onChange={(event) => {
            setDay(event.target.value);
            if (!day && event.target.value)
              trackEvent('Public Tool Used', { tool: 'kyckling-vecka-for-vecka' });
          }}
        />
      </label>
      <div aria-live="polite" className="mt-3">
        {day && (!week || day < '1900-01-01') && <p>Välj ett datum från 1900 till och med i dag.</p>}
        {week && (
          <p className="font-medium">
            Kullen är inne på vecka {week}.{!activity && ' Här visas de första åtta veckorna.'}
          </p>
        )}
        {week && activity && (
          <SaveToolResult
            tool="kyckling-vecka-for-vecka"
            title={hatchTools['kyckling-vecka-for-vecka'].h1}
            result={'Kläckdag ' + day + ' · Vecka ' + week + ' · ' + activity.join('\n')}
          />
        )}
      </div>
      <p className="mt-6 mb-3 text-sm text-muted-foreground">
        Veckorna ger förslag på vad du kan följa i din journal. Tillväxten varierar. Fortsätt med den dagliga
        tillsynen under hela perioden.
      </p>
      <ol className="space-y-2">
        {weeks.map(([label, text], i) => (
          <li
            key={label}
            aria-current={week === i + 1 ? 'step' : undefined}
            className="border rounded-xl p-4 aria-[current]:border-primary aria-[current]:bg-primary/5"
          >
            <h2 className="font-medium">
              Vecka {i + 1} · {label}
            </h2>
            {week && (
              <p className="text-sm tabular-nums mt-1 text-primary">
                {addDaysIso(day, i * 7)} – {addDaysIso(day, i * 7 + 6)}
              </p>
            )}
            <p className="mt-1 text-sm leading-relaxed">{text}</p>
          </li>
        ))}
      </ol>
      <ContentSources
        className="mt-6"
        sources={[
          {
            href: 'https://extension.psu.edu/brooding-of-domestic-fowl',
            publisher: 'Penn State Extension',
            label: 'Uppfödning av kycklingar',
          },
          {
            href: 'https://extension.psu.edu/space-should-increase-as-birds-grow',
            publisher: 'Penn State Extension',
            label: 'Utrymme och tillväxt',
          },
        ]}
      />
    </>
  );
}
