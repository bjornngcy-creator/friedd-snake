/**
 * Runs `fn` over `items` with at most `limit` calls in flight at once.
 *
 * Extracted from the dashboard page (Phase 3.1 QA fix 2, badge staleness) so
 * the Phase 4 portfolio page can refresh every distinct ticker's price
 * without firing an unbounded burst of Finnhub calls (or DB writes), the
 * exact same way the dashboard already does — one shared implementation
 * instead of two copies drifting apart.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]);
    }
  }

  const workerCount = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}
