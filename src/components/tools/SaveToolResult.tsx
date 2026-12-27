import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isSpecies } from '@/lib/hatchSpecies';
import { isIsoDay } from '@/lib/isoDay';
import { storeToolDraft, type ToolDraft } from '@/lib/tools/resultDraft';

type Props = { tool: string; title: string; result: string; startDate?: string; species?: string };

export default function SaveToolResult({ tool, title, result, startDate, species }: Props) {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  function open(draft: ToolDraft) {
    try {
      const id = storeToolDraft(draft);
      const path = draft.kind === 'hatching' ? '/app/avel?tab=hatching' : '/app/dagbok?write=1';
      navigate(path + '&draft=' + id);
    } catch {
      setFailed(true);
    }
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden" data-tool-action={tool}>
      {isSpecies(species) && isIsoDay(startDate) && (
        <Button
          type="button"
          className="gap-2 min-h-11"
          onClick={() => open({ kind: 'hatching', species, startDate })}
        >
          <CalendarPlus className="size-4" aria-hidden />
          Följ min kull
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        className="gap-2 min-h-11"
        disabled={!result.trim()}
        onClick={() => open({ kind: 'diary', text: title + '\n' + result })}
      >
        <BookOpen className="size-4" aria-hidden />
        Spara i dagboken
      </Button>
      {failed && (
        <p className="w-full text-sm text-destructive" role="alert">
          Webbläsaren kan inte spara utkastet. Kopiera resultatet innan du lämnar sidan.
        </p>
      )}
    </div>
  );
}
