import { Candle } from './timeSeries';
export type { Candle };

export const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', 'D', 'W', 'M'] as const;

export const getTimeframeMinutes = (timeframe: string): number => {
  const unit = timeframe.slice(-1);
  const value = parseInt(timeframe.slice(0, -1), 10) || 1;

  switch (unit) {
    case 'm': return value;
    case 'h': return value * 60;
    case 'D': return 1440;
    case 'W': return 10080;
    case 'M': return 43200;
    default: return 1;
  }
};

export const getTimeframeMs = (timeframe: string): number => {
  return getTimeframeMinutes(timeframe) * 60 * 1000;
};

/**
 * How many base candles correspond to 1 step in the target chart timeframe.
 * Fixes the bug where non-M1 CSVs (e.g. M15 or H1) jumped 60x too far on 1h.
 */
export const getStepCount = (timeframe: string, baseMinutes: number = 1): number => {
  const safeBase = Math.max(1, baseMinutes);
  const targetMinutes = getTimeframeMinutes(timeframe);
  return Math.max(1, Math.round(targetMinutes / safeBase));
};

/**
 * Consistent decimal precision across chart axes, crosshair, trade lines, and tables.
 */
export const getPricePrecision = (price: number): number => {
  const abs = Math.abs(price);
  if (!isFinite(abs) || abs === 0) return 2;
  if (abs >= 1000) return 2;
  if (abs >= 100) return 2;
  if (abs >= 10) return 3;
  if (abs >= 1) return 5;
  if (abs >= 0.01) return 5;
  return 6;
};

export const formatPrice = (price: number, precision?: number): string => {
  if (!isFinite(price)) return '0';
  const p = precision !== undefined ? precision : getPricePrecision(price);
  return price.toFixed(p);
};

/**
 * Calculates the clean bucket start timestamp for a given time and timeframe.
 * Aligned to UTC natural market boundaries:
 * - 1m, 5m, 15m, 1h, 4h: UTC boundary intervals
 * - D: 00:00:00 UTC
 * - W: Monday 00:00:00 UTC (1970-01-05 00:00:00 UTC)
 * - M: 1st day of month 00:00:00 UTC
 */
export const getBucketTime = (time: number, timeframe: string): number => {
  const unit = timeframe.slice(-1);
  const value = parseInt(timeframe.slice(0, -1), 10) || 1;

  if (unit === 'm') {
    const bucketMs = value * 60 * 1000;
    return Math.floor(time / bucketMs) * bucketMs;
  }

  if (unit === 'h') {
    const bucketMs = value * 60 * 60 * 1000;
    return Math.floor(time / bucketMs) * bucketMs;
  }

  if (unit === 'D') {
    const dayMs = 24 * 60 * 60 * 1000;
    return Math.floor(time / dayMs) * dayMs;
  }

  if (unit === 'W') {
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const mondayOffset = 345600000; // 1970-01-05 00:00:00 UTC
    return Math.floor((time - mondayOffset) / weekMs) * weekMs + mondayOffset;
  }

  if (unit === 'M') {
    const d = new Date(time);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  }

  return Math.floor(time / 60000) * 60000;
};

/**
 * Aggregates base candles into higher timeframe candles using UTC bucket boundaries.
 */
export const aggregateCandles = (
  baseCandles: Candle[],
  timeframe: string,
  baseMinutes: number = 1
): Candle[] => {
  if (baseCandles.length === 0) return [];
  const targetMinutes = getTimeframeMinutes(timeframe);
  if (targetMinutes <= Math.max(1, baseMinutes)) {
    return baseCandles;
  }

  const aggregated: Candle[] = [];
  let currentBucket: number | null = null;
  let currentCandle: Candle | null = null;

  for (let i = 0; i < baseCandles.length; i++) {
    const c = baseCandles[i];
    const bucket = getBucketTime(c.time, timeframe);

    if (bucket !== currentBucket) {
      if (currentCandle) {
        aggregated.push(currentCandle);
      }
      currentBucket = bucket;
      currentCandle = {
        time: bucket,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume || 0,
      };
    } else if (currentCandle) {
      if (c.high > currentCandle.high) currentCandle.high = c.high;
      if (c.low < currentCandle.low) currentCandle.low = c.low;
      currentCandle.close = c.close;
      currentCandle.volume += c.volume || 0;
    }
  }

  if (currentCandle) {
    aggregated.push(currentCandle);
  }

  return aggregated;
};

/**
 * Returns the index of the LAST base candle belonging to the same UTC timeframe bucket as `fromIndex`.
 * Used to snap initial replay/drill positions to a 100% closed higher-timeframe candle.
 */
export const getBucketEndIndex = (
  baseCandles: Candle[],
  fromIndex: number,
  timeframe: string,
  baseMinutes: number = 1
): number => {
  if (baseCandles.length === 0) return 0;
  const clamped = Math.max(0, Math.min(fromIndex, baseCandles.length - 1));
  if (getTimeframeMinutes(timeframe) <= Math.max(1, baseMinutes)) {
    return clamped;
  }

  const bucket = getBucketTime(baseCandles[clamped].time, timeframe);
  let idx = clamped;
  while (
    idx + 1 < baseCandles.length &&
    getBucketTime(baseCandles[idx + 1].time, timeframe) === bucket
  ) {
    idx++;
  }
  return idx;
};

/**
 * Advances replay to the exact closing base candle of the current (if still forming)
 * or next UTC timeframe bucket. Never drifts out of sync across gaps or weekends.
 */
export const getNextBucketEndIndex = (
  baseCandles: Candle[],
  currentIndex: number,
  timeframe: string,
  baseMinutes: number = 1
): number => {
  if (baseCandles.length === 0) return 0;
  const maxIdx = baseCandles.length - 1;
  const clamped = Math.max(0, Math.min(currentIndex, maxIdx));
  if (getTimeframeMinutes(timeframe) <= Math.max(1, baseMinutes)) {
    return Math.min(maxIdx, clamped + 1);
  }

  const currentBucket = getBucketTime(baseCandles[clamped].time, timeframe);
  if (
    clamped + 1 <= maxIdx &&
    getBucketTime(baseCandles[clamped + 1].time, timeframe) === currentBucket
  ) {
    return getBucketEndIndex(baseCandles, clamped, timeframe, baseMinutes);
  }

  if (clamped >= maxIdx) return maxIdx;
  return getBucketEndIndex(baseCandles, clamped + 1, timeframe, baseMinutes);
};

/**
 * Steps replay backward to the exact closing base candle of the previous UTC timeframe bucket.
 */
export const getPrevBucketEndIndex = (
  baseCandles: Candle[],
  currentIndex: number,
  timeframe: string,
  baseMinutes: number = 1
): number => {
  if (baseCandles.length === 0) return 0;
  const maxIdx = baseCandles.length - 1;
  const clamped = Math.max(0, Math.min(currentIndex, maxIdx));
  if (getTimeframeMinutes(timeframe) <= Math.max(1, baseMinutes)) {
    return Math.max(0, clamped - 1);
  }

  const currentBucket = getBucketTime(baseCandles[clamped].time, timeframe);
  let startIdx = clamped;
  while (
    startIdx > 0 &&
    getBucketTime(baseCandles[startIdx - 1].time, timeframe) === currentBucket
  ) {
    startIdx--;
  }
  return Math.max(0, startIdx - 1);
};

export interface FormingCandleInfo {
  isForming: boolean;
  includedBars: number;
  expectedBars: number | null;
}

/**
 * Strictly causal check (zero lookahead) telling whether the latest visible HTF candle
 * at `currentIndex` is still forming or already closed on its UTC boundary.
 */
export const getFormingCandleInfo = (
  baseCandles: Candle[],
  currentIndex: number,
  timeframe: string,
  baseMinutes: number = 1
): FormingCandleInfo | null => {
  if (baseCandles.length === 0) return null;
  const safeBase = Math.max(1, baseMinutes);
  const targetMin = getTimeframeMinutes(timeframe);
  if (targetMin <= safeBase) return null;

  const maxIdx = Math.max(0, Math.min(currentIndex, baseCandles.length - 1));
  const currentBase = baseCandles[maxIdx];
  const currentBucket = getBucketTime(currentBase.time, timeframe);

  let startIdx = maxIdx;
  while (
    startIdx > 0 &&
    getBucketTime(baseCandles[startIdx - 1].time, timeframe) === currentBucket
  ) {
    startIdx--;
  }

  const includedBars = maxIdx - startIdx + 1;
  const expectedBars = targetMin % safeBase === 0 ? targetMin / safeBase : null;
  const isForming =
    getBucketTime(currentBase.time + safeBase * 60 * 1000, timeframe) === currentBucket;

  return {
    isForming,
    includedBars,
    expectedBars,
  };
};

