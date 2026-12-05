import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { rankHensByWeek, type HenRaceEgg, type HenRaceHen } from '@/lib/henRace';
import { todayLocal } from '@/lib/datetime';

interface HenRaceCardProps {
  eggs: HenRaceEgg[];
  hens: (HenRaceHen & { image_url?: string | null; breed?: string | null })[];
  today?: string;
}

/** Individual totals stay distinct from eggs logged for the flock as a whole. */
export default function HenRaceCard({ eggs, hens, today = todayLocal() }: HenRaceCardProps) {
  const ranked = useMemo(() => rankHensByWeek(eggs, hens, new Date(`${today}T12:00:00`)), [eggs, hens, today]);
  const totals = new Map(ranked.map((entry) => [entry.henId, entry.weekEggs]));
  const shown = [...hens].sort((a, b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'sv')).slice(0, 6);

  if (shown.length === 0) return null;

  return (
    <section className="today-v3__panel today-v3__flock" aria-labelledby="today-flock-heading">
      <div className="today-v3__section-heading">
        <div><h2 id="today-flock-heading">Dina hönor</h2><p className="today-v3__section-meta">Individloggade ägg senaste 7 dagarna</p></div>
        <Link to="/app/hens" className="today-v3__link">Hela flocken <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
      <ul className="today-v3__hens" role="list">
        {shown.map((hen) => (
          <li key={hen.id}>
            <Link to={`/app/hens/${hen.id}`} className="today-v3__hen">
              <Avatar className="today-v3__hen-avatar">
                <AvatarImage src={hen.image_url ?? undefined} alt="" />
                <AvatarFallback>{hen.name.slice(0, 1).toLocaleUpperCase('sv-SE')}</AvatarFallback>
              </Avatar>
              <span className="today-v3__hen-name"><strong>{hen.name}</strong><small>{hen.breed || 'Ras ej angiven'}</small></span>
              <span className="today-v3__hen-eggs">{totals.has(hen.id) ? <><strong>{totals.get(hen.id)}</strong> ägg</> : <small>Ingen individloggning</small>}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
