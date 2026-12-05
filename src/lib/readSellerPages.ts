/** Keep seller totals complete beyond the API's per-request row limit. */
export async function readSellerPages<T extends { id: string }>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = 500,
): Promise<T[]> {
  const rows = new Map<string, T>();
  for (let from = 0; ; from += pageSize) {
    const result = await read(from, from + pageSize - 1);
    if (result.error) throw result.error;
    const page = result.data || [];
    for (const row of page) if (!rows.has(row.id)) rows.set(row.id, row);
    if (page.length < pageSize) return [...rows.values()];
  }
}
