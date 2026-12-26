import { hatchSpecies, speciesKeys, type Species } from '@/lib/hatchSpecies';
import { Input } from '@/components/ui/input';

interface Props {
  species: Species;
  startDate: string;
  onSpecies: (species: Species) => void;
  onStart: (date: string) => void;
}

export default function HatchDates({ species, startDate, onSpecies, onStart }: Props) {
  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <label className="block min-w-0 text-sm font-medium">
        Art
        <select
          value={species}
          onChange={(e) => onSpecies(e.target.value as Species)}
          className="mt-2 h-12 w-full rounded-xl border border-input bg-background px-3 text-base"
        >
          {speciesKeys.map((key) => (
            <option key={key} value={key}>
              {hatchSpecies[key].label}
            </option>
          ))}
        </select>
      </label>
      <label className="block min-w-0 text-sm font-medium">
        När lades äggen till ruvning?
        <Input
          type="date"
          min="1900-01-01"
          max="9999-10-31"
          required
          value={startDate}
          onChange={(e) => onStart(e.target.value)}
          className="mt-2 h-12 min-w-0 rounded-xl text-base"
        />
      </label>
    </div>
  );
}
