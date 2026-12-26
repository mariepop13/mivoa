import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { estimate, recordCost, reserve, setLimit, usage } from '../memory-budget';

describe('Memory budget', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 30, 23, 59));
    vi.stubGlobal('navigator', { locks: { request: (_key: string, action: () => unknown) => action() } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });
  it('starts at 100 and rejects invalid limits', () => {
    expect(usage().limit).toBe(100);
    expect(estimate(100)).toBeCloseTo(0.06);
    for (const n of [0, 0.5, -1, NaN, 1001]) expect(() => setLimit(n)).toThrow();
    expect(usage().limit).toBe(100);
  });
  it('preserves spending on changes and tracks the request day across midnight', async () => {
    const day = await reserve(() => true);
    setLimit(1);
    expect(await reserve(() => true)).toBeNull();
    setLimit(2);
    await reserve(() => true);
    expect(usage().spent).toBe(2);
    vi.advanceTimersByTime(120000);
    await recordCost(day!, 0.00004);
    expect(usage().today.spent).toBe(0);
    expect(usage().month).toEqual({ spent: 2, usd: 0.00004, unknown: 1 });
    await recordCost((await reserve(() => true))!, undefined);
    expect(usage().month.unknown).toBe(2);
    vi.advanceTimersByTime(86400000);
    expect(usage().month.spent).toBe(0);
    expect(usage().usd).toBe(0.00004);
    expect(usage().limit).toBe(2);
  });
  it('carries over legacy counts without misdating the cumulative cost', () => {
    localStorage.setItem('mivoa:local:vector-usage:v1', JSON.stringify({
      day: '2026-0-30', spent: 9, usd: 1.25, calls: 30, unknown: 0,
    }));
    expect(usage().today).toEqual({ spent: 9, usd: 0, unknown: 9 });
    expect(usage().usd).toBe(1.25);
  });
});
