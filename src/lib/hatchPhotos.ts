import { supabase } from '@/integrations/supabase/client';

// Called only after the row is gone. Stop on a stale listing or partial delete so retries cannot loop.
export async function removeHatchPhotos(owner: string, id: string) {
  const bucket = supabase.storage.from('hatch-journal');
  const folder = owner + '/' + id;
  let previousFirst: string | undefined;
  for (;;) {
    const { data: files, error } = await bucket.list(folder, {
      limit: 100,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (error || !files) throw new Error('Bilderna kunde inte läsas.');
    if (files.length === 0) return;
    if (files[0].name === previousFirst || files.some((f) => !/^[0-9a-f-]{36}\.jpg$/.test(f.name))) {
      throw new Error('Bilderna kunde inte rensas.');
    }
    previousFirst = files[0].name;
    const { error: failed } = await bucket.remove(files.map((f) => folder + '/' + f.name));
    if (failed) throw failed;
  }
}
