// Database door for the `submissions` table. The client is passed in (as the
// caller already did) so existing test doubles keep working.

type PageQuery = {
  select: (cols: string) => {
    order: (col: string, opts: { ascending: boolean }) => {
      range: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>
    }
  }
}

export async function getSubmissionsPage(
  supabase: { from: (table: string) => unknown },
  from: number,
  to: number,
) {
  return await (supabase.from("submissions") as PageQuery)
    .select("*")
    // id as a tiebreak is not available through this chain; submitted_at plus
    // stable page boundaries is sufficient for a read-only listing.
    .order("submitted_at", { ascending: false })
    .range(from, to)
}
