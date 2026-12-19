import { describe, expect, it } from "vitest";
import { median, medianTime } from "./median-timing";

describe("median", () => {
  it("takes the middle value of an odd list and the mean of the middle two of an even one", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([5, 1, 4, 2])).toBe(3);
    expect(median([7])).toBe(7);
  });

  it("does not change its input and refuses an empty list", () => {
    const xs = [3, 1, 2];
    median(xs);
    expect(xs).toEqual([3, 1, 2]);
    expect(() => median([])).toThrow();
  });
});

describe("medianTime", () => {
  /** A fake clock: each run takes the next duration in the list. */
  function fake(durations: number[]) {
    let now = 0;
    let calls = 0;
    const run = () => {
      now += durations[calls++] ?? 0;
    };
    return { run, clock: () => now, calls: () => calls };
  }

  it("runs once untimed, then times the rest and returns their median", async () => {
    // Warm-up takes 1000 ms and is ignored; one slow timed run (900) is ignored too.
    const f = fake([1000, 100, 900, 120]);
    await expect(medianTime(f.run, 3, f.clock)).resolves.toBe(120);
    expect(f.calls()).toBe(4);
  });

  it("fails a budget when the code is slow on most runs", async () => {
    const f = fake([0, 3100, 2900, 3200]);
    expect(await medianTime(f.run, 3, f.clock)).toBeGreaterThan(3000);
  });

  it("awaits async runs and defaults to performance.now", async () => {
    let n = 0;
    const ms = await medianTime(async () => {
      n++;
      await Promise.resolve();
    });
    expect(n).toBe(4);
    expect(ms).toBeGreaterThanOrEqual(0);
  });

  it("refuses a run count that is not a positive integer", async () => {
    await expect(medianTime(() => {}, 0)).rejects.toThrow();
    await expect(medianTime(() => {}, 1.5)).rejects.toThrow();
  });
});
