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
