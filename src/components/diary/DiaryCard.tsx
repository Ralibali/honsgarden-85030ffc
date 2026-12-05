import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Pencil } from 'lucide-react';
import { api } from '@/lib/api';
import { diaryDateLabel, diaryEntries } from '@/lib/diary';

export default function DiaryCard({ demo = false }: { demo?: boolean }) {
  const { data: logs = [], isPending, isError } = useQuery({ queryKey: ['health-logs', 'diary'], queryFn: () => api.getDiaryLogs() });
  const latest = diaryEntries(logs)[0];
  const path = demo ? '/demo?view=diary' : '/app/dagbok';

  return (
    <section data-private-content className="today-v3__panel today-v3__diary" aria-labelledby="diary-heading">
      <div className="today-v3__section-heading">
        <h2 id="diary-heading">Ur dagboken</h2>
        <Link to={path} className="today-v3__link">Alla inlägg <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
      {isPending ? (
        <p role="status" className="today-v3__section-meta">Hämtar din dagbok…</p>
      ) : isError ? (
        <p className="today-v3__section-meta">Dagboken kunde inte hämtas. Öppna alla inlägg för att försöka igen.</p>
      ) : latest ? (
        <Link to={path} className="today-v3__diary-entry">
          <time dateTime={latest.date}>{diaryDateLabel(latest.date)}</time>
          <p>{latest.description}</p>
        </Link>
      ) : (
        <p className="today-v3__section-meta">Spara första ägget, en ny höna eller något du vill minnas.</p>
      )}
      <Link to={`${path}${demo ? '&' : '?'}write=1`} className="today-v3__write"><Pencil size={16} aria-hidden="true" />Skriv i dagboken</Link>
    </section>
  );
}
