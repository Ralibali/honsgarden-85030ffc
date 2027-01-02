import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { prepareAgdaChore, suggestAgdaChore } from '@/lib/agdaChore';
import { todayLocal } from '@/lib/datetime';

export default function AgdaChoreSuggestion({ children = null }: { children?: ReactNode }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const eggs = useQuery({ queryKey: ['eggs'], queryFn: () => api.getEggs() });
  const chores = useQuery({ queryKey: ['daily-chores'], queryFn: () => api.getDailyChores(), staleTime: 30_000 });
  if (!eggs.isSuccess || !chores.isSuccess || eggs.fetchStatus !== 'idle' || chores.fetchStatus !== 'idle') return children;
  const suggestion = suggestAgdaChore(eggs.data, chores.data, todayLocal());
  if (!suggestion) return children;
  return (
    <aside data-private-content aria-label="Agdas förslag" className="agda-message agda-message--assistant mx-auto text-left text-sm">
      <strong className="break-words">{suggestion.title}</strong>
      <p className="mt-1">{suggestion.reason}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {suggestion.eggDate && (
          <Button asChild size="sm">
            <Link to={'/app/eggs?log=1&date=' + suggestion.eggDate}>Öppna Äggboken</Link>
          </Button>
        )}
        {suggestion.existing ? (
          <Button asChild size="sm" variant="outline"><Link to="/app/tasks">Visa sysslor</Link></Button>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => {
            prepareAgdaChore(client, suggestion.title);
            navigate('/app/tasks');
          }}>
            Förbered syssla
          </Button>
        )}
      </div>
    </aside>
  );
}
