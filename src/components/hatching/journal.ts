import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { selectAll } from '@/lib/selectAll';
import { daysBetweenIso } from '@/lib/isoDay';

export type Batch = {
  id: string;
  user_id?: string;
  egg_count: number;
  start_date: string;
  outcome_date?: string | null;
  hatched_count?: number | null;
  status?: string | null;
};

export const eggStates = {
  observed: { label: 'Kontrollerat', shell: '#c4d9e3', mark: '✓' },
  developing: { label: 'Utvecklas', shell: '#abcba6', mark: '+' },
  uncertain: { label: 'Osäkert', shell: '#f4c778', mark: '?' },
  clear: { label: 'Ser klart ut', shell: '#d8d2f1', mark: '○' },
  stopped: { label: 'Avstannat', shell: '#e5a292', mark: '–' },
  hatched: { label: 'Kläckt', shell: '#f9df72', mark: '★' },
  removed: { label: 'Borttaget', shell: '#c3c4c6', mark: '×' },
};

export type EggState = keyof typeof eggStates;
export type Observation = {
  id: string;
  hatch_id: string;
  egg_no: number;
  status: EggState;
  note: string | null;
  observed_on: string;
  photo_path: string | null;
  created_at: string;
};
type WeekInput = {
  hatch_id: string;
  week_no: number;
  chick_count: number;
  temperature_c: number | null;
  note: string | null;
};
export type Week = WeekInput & { updated_at: string };

// Narrow contract for the two tables introduced with hatching v2.
type Table<Row, Insert, Update> = { Row: Row; Insert: Insert; Update: Update; Relationships: [] };
type JournalDb = {
  public: {
    Tables: {
      hatch_observations: Table<Observation, Omit<Observation, 'created_at'>, never>;
      hatch_weeks: Table<Week, WeekInput, Partial<WeekInput>>;
    };
    Views: Record<never, never>;
    Functions: { remove_hatch_photo: { Args: { p_observation: string }; Returns: string | null } };
  };
};
const db = supabase as unknown as SupabaseClient<JournalDb>;
const photos = () => db.storage.from('hatch-journal');
export const observationKey = (id: string) => ['hatch-observations', id] as const;

export async function listObservations(hatch: string) {
  const { data, error } = await selectAll<Observation>(() =>
    db
      .from('hatch_observations')
      .select('*')
      .eq('hatch_id', hatch)
      .order('observed_on', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
  );
  if (error) throw error;
  return data ?? [];
}

export function byEgg(rows: Observation[]) {
  // Newest observation first, even if an older check was entered afterwards.
  const entries = new Map<number, Observation[]>();
  for (const row of rows) {
    if (!entries.has(row.egg_no)) entries.set(row.egg_no, []);
    entries.get(row.egg_no)!.push(row);
  }
  return entries;
}

export async function getPhoto(batch: Batch, path: string) {
  const prefix = batch.user_id + '/' + batch.id + '/';
  if (
    !batch.user_id ||
    !path.startsWith(prefix) ||
    !/^[a-f0-9-]{36}\.jpg$/i.test(path.slice(prefix.length))
  ) {
    throw new Error('Ogiltig bildsökväg.');
  }
  // Download with the user's current permissions. Only a temporary blob URL goes into the DOM.
  const { data, error } = await photos().download(path);
  if (error || !data) throw new Error('Bilden kunde inte öppnas.');
  return data;
}

export function validPhoto(file: File) {
  return (
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
    file.size > 0 &&
    file.size <= 16 * 1024 * 1024
  );
}

// Re-encode rather than uploading an original that may include GPS/EXIF data.
async function toJpeg(file: File): Promise<Blob> {
  if (!validPhoto(file)) throw new Error('Bilden måste vara JPG, PNG eller WebP, högst 16 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error();
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84));
    if (!photo || photo.type !== 'image/jpeg' || photo.size > 2_000_000) throw new Error();
    return photo;
  } catch {
    throw new Error('Bilden gick inte att läsa. Prova ett annat foto.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function recordEgg(
  owner: string | undefined,
  entry: Omit<Observation, 'photo_path' | 'created_at' | 'id'>,
  file: File | null
) {
  const id = crypto.randomUUID();
  if (file && !owner) throw new Error('Bilden kan inte sparas utan en gårdsägare.');
  const path = file ? owner + '/' + entry.hatch_id + '/' + id + '.jpg' : null;
  if (file && path) {
    const blob = await toJpeg(file);
    const { error } = await photos().upload(path, blob, { contentType: 'image/jpeg', cacheControl: '0' });
    if (error) throw new Error('Fotot kunde inte laddas upp. Försök igen.');
  }
  try {
    const { error } = await db.from('hatch_observations').insert({ ...entry, id, photo_path: path });
    if (error) throw error;
  } catch {
    // Deletion policy permits cleanup only if the journal does not reference the file.
    if (path)
      await photos()
        .remove([path])
        .catch(() => undefined);
    throw new Error('Kunde inte spara. Kontrollera anslutningen och att kullen fortfarande är öppen.');
  }
}

// One statement: a lost connection never leaves half a candling behind. With the
// same ids a retry after a lost response adds nothing.
export async function recordEggs(entries: Omit<Observation, 'photo_path' | 'created_at' | 'note'>[]) {
  const { error } = await db.from('hatch_observations').upsert(
    entries.map((entry) => ({ ...entry, note: null, photo_path: null })),
    { onConflict: 'id', ignoreDuplicates: true }
  );
  if (error)
    throw new Error('Kunde inte spara. Kontrollera anslutningen och att kullen fortfarande är öppen.');
}

// Storage keeps every file the journal refers to, so the database lets go first. It returns
// the path for as long as the file exists, which also confirms that the file really is gone.
export async function removePhoto(observation: string) {
  const detach = async () => {
    const { data, error } = await db.rpc('remove_hatch_photo', { p_observation: observation });
    if (error)
      throw new Error(error.code === '42501' ? error.message : 'Fotot kunde inte tas bort. Försök igen.');
    return data;
  };
  const path = await detach();
  if (!path) return;
  await photos()
    .remove([path])
    .catch(() => undefined);
  if (await detach()) throw new Error('Filen kunde inte raderas. Försök igen.');
}

export function currentWeek(day: string, today: string) {
  const days = daysBetweenIso(day, today);
  return days === null || days < 0 ? 0 : Math.floor(days / 7) + 1;
}

export async function listWeeks(hatch: string) {
  const { data, error } = await db
    .from('hatch_weeks')
    .select('*')
    .eq('hatch_id', hatch)
    .order('week_no', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

// The role policy and check_hatch_entry guard writes in the database. Match the
// original version in the same statement, including its full timestamp precision.
export async function saveWeek(entry: WeekInput, version: string | null): Promise<Week | null> {
  const { hatch_id, week_no, ...changes } = entry;
  const weeks = db.from('hatch_weeks');
  const write =
    version === null
      ? weeks.insert(entry)
      : weeks.update(changes).eq('hatch_id', hatch_id).eq('week_no', week_no).eq('updated_at', version);
  const { data, error } = await write
    .select('hatch_id,week_no,chick_count,temperature_c,note,updated_at')
    .single();
  if (error?.code === '23505' || error?.code === 'PGRST116') return null;
  if (error?.code === '42501') throw new Error('Du saknar behörighet att spara veckan.');
  if (error || !data?.updated_at)
    throw new Error('Kunde inte spara veckan. Kontrollera antalet och anslutningen.');
  return data;
}
