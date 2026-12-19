/**
 * Timing helper for the performance budgets (TESTING.md V-08, ADR-078): one warm-up run,
 * then the median of `times` timed runs. The median ignores one slow tick on a shared CI
 * runner without hiding a real slowdown, which would move every run.
 * Test-only code; it lives in src/ so the perf tests and its own test share it.
 */
export type Clock = () => number;

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error("median of an empty list");
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Runs `run` once untimed, then `times` timed runs; returns the median in ms. */
export async function medianTime(
  run: () => unknown,
  times = 3,
  clock: Clock = () => performance.now(),
): Promise<number> {
  if (!Number.isInteger(times) || times < 1)
    throw new Error("times must be a positive integer");
  await run();
  const samples: number[] = [];
  for (let i = 0; i < times; i++) {
    const t = clock();
    await run();
    samples.push(clock() - t);
  }
  return median(samples);
}
