import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { checkKinship } from '@/components/breeding/kinship';
import { familyBirds, ringFields, type Rings } from '@/lib/tools/hatchResults';
import { hatchTools } from '@/data/hatchTools.mjs';
import { trackEvent } from '@/lib/analytics';
import SaveToolResult from './SaveToolResult';

function familyCheck(a: Rings, b: Rings) {
  if (!a.self?.trim() || !b.self?.trim()) return null;
  const left = familyBirds(a);
  const right = familyBirds(b);
  return checkKinship([...left, ...right], left[0].id, right[0].id, 2);
}

export default function RingCheck() {
  const [families, setFamilies] = useState<Rings[]>([{}, {}]);
  const [submitted, setSubmitted] = useState(false);
  const result = submitted && familyCheck(families[0], families[1]);
  return (
    <>
      <p className="text-sm text-muted-foreground mb-5">
        Använd ett unikt ringnummer för varje individ. Skriv samma nummer varje gång fågeln förekommer. Lämna
        okända uppgifter tomma.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          trackEvent('Public Tool Used', { tool: 'slaktskapskontroll' });
        }}
      >
        <div className="grid sm:grid-cols-2 gap-6">
          {['Tupp', 'Höna'].map((sex, i) => (
            <fieldset key={sex} className="min-w-0">
              <legend className="text-xl font-serif">{sex}</legend>
              <div className="grid grid-cols-2 gap-3 mt-2">
                {ringFields.map(([key, name]) => {
                  const value = families[i][key] || '';
                  const parent = key.startsWith('mother') ? 'mother' : 'father';
                  return (
                    <label
                      className={'text-sm font-medium ' + (key === 'self' ? 'col-span-2' : '')}
                      key={key}
                    >
                      {name}
                      <Input
                        value={value}
                        aria-label={sex + ' ' + name.toLowerCase()}
                        autoComplete="off"
                        maxLength={32}
                        required={key === 'self'}
                        disabled={
                          key !== 'self' &&
                          key !== 'mother' &&
                          key !== 'father' &&
                          !families[i][parent]?.trim()
                        }
                        className="mt-1 h-11 text-base"
                        onChange={(event) => {
                          const next = { ...families[i], [key]: event.target.value };
                          if ((key === 'mother' || key === 'father') && !event.target.value.trim()) {
                            delete next[(key + 'Mother') as keyof Rings];
                            delete next[(key + 'Father') as keyof Rings];
                          }
                          setFamilies((old) => old.map((f, index) => (index === i ? next : f)));
                          setSubmitted(false);
                        }}
                      />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <p className="text-sm text-muted-foreground my-4">
          Fyll i en förälder för att kunna ange den fågelns föräldrar.
        </p>
        <Button type="submit" className="h-11">
          Jämför släktleden
        </Button>
      </form>
      {submitted && !result && <p role="alert">Ange två ringnummer.</p>}
      {result && (
        <>
          <div className="bg-primary/5 mt-5 p-4 rounded-xl break-words" role="status">
            <h2 className="font-serif text-xl">{result.title}</h2>
            <p className="mt-1">{result.detail}</p>
          </div>
          {result.kind !== 'invalid' && (
            <SaveToolResult
              tool="slaktskapskontroll"
              title={hatchTools.slaktskapskontroll.h1}
              result={
                families.map((f) => f.self?.trim()).join(' × ') + '\n' + result.title + '\n' + result.detail
              }
            />
          )}
        </>
      )}
    </>
  );
}
