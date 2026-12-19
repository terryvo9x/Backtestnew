import { Candle } from './timeSeries';
import { aggregateCandles, getBucketTime, getTimeframeMinutes } from './timeframeUtils';

export class DataManager {
  private baseCandles: Candle[] = [];
  private baseMinutes: number = 1;
  private fullCache: Map<string, Candle[]> = new Map();
  // Incremental cache for getVisibleCandles to avoid allocating huge arrays unnecessarily
  private lastVisibleKey: string = '';
  private lastVisibleResult: Candle[] = [];

  constructor(baseCandles: Candle[] = [], baseMinutes: number = 1) {
    this.baseCandles = baseCandles;
    this.baseMinutes = Math.max(1, baseMinutes);
  }

  public setBaseData(candles: Candle[], baseMinutes: number = 1) {
    const safeMinutes = Math.max(1, baseMinutes);
    if (this.baseCandles === candles && this.baseMinutes === safeMinutes) return;
    this.baseCandles = candles;
    this.baseMinutes = safeMinutes;
    this.clearCache();
  }

  // Keep alias for compatibility
  public setM1Candles(candles: Candle[]) {
    this.setBaseData(candles, this.baseMinutes);
  }

  public getBaseMinutes(): number {
    return this.baseMinutes;
  }

  public clearCache() {
    this.fullCache.clear();
    this.lastVisibleKey = '';
    this.lastVisibleResult = [];
  }

  /**
   * Get full aggregated candles for the entire dataset
   */
  public getCandles(timeframe: string): Candle[] {
    if (this.baseCandles.length === 0) return this.baseCandles;
    if (getTimeframeMinutes(timeframe) <= this.baseMinutes) {
      return this.baseCandles;
    }

    const cached = this.fullCache.get(timeframe);
    if (cached) return cached;

    const aggregated = aggregateCandles(this.baseCandles, timeframe, this.baseMinutes);
    this.fullCache.set(timeframe, aggregated);
    return aggregated;
  }

  /**
   * Get visible candles for replay up to currentIndex in baseCandles.
   * - Strictly prevents lookahead bias (no future candles).
   * - Live forming candle matches current base candle close across all timeframes.
   * - Handles baseMinutes > 1m cleanly (e.g. M15 or H1 CSVs).
   * - Caches last result key to prevent redundant work on repeated calls.
   */
  public getVisibleCandles(timeframe: string, upToIndex: number): Candle[] {
    if (this.baseCandles.length === 0) return [];
    const maxIdx = Math.max(0, Math.min(upToIndex, this.baseCandles.length - 1));
    const cacheKey = `${timeframe}:${maxIdx}:${this.baseMinutes}`;
    if (cacheKey === this.lastVisibleKey) {
      return this.lastVisibleResult;
    }

    let result: Candle[];
    if (getTimeframeMinutes(timeframe) <= this.baseMinutes) {
      result = this.baseCandles.slice(0, maxIdx + 1);
    } else {
      const currentBase = this.baseCandles[maxIdx];
      const currentBucket = getBucketTime(currentBase.time, timeframe);
      const full = this.getCandles(timeframe);

      // Binary search for completed candles strictly before currentBucket
      let low = 0;
      let high = full.length - 1;
      let completedCount = 0;

      while (low <= high) {
        const mid = (low + high) >> 1;
        if (full[mid].time < currentBucket) {
          completedCount = mid + 1;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }

      const completedCandles = full.slice(0, completedCount);

      // Aggregate live forming candle from baseCandles in current bucket up to maxIdx
      let startIdx = maxIdx;
      while (
        startIdx > 0 &&
        getBucketTime(this.baseCandles[startIdx - 1].time, timeframe) === currentBucket
      ) {
        startIdx--;
      }

      const firstInBucket = this.baseCandles[startIdx];
      let highPrice = firstInBucket.high;
      let lowPrice = firstInBucket.low;
      let volume = firstInBucket.volume || 0;

      for (let i = startIdx + 1; i <= maxIdx; i++) {
        const c = this.baseCandles[i];
        if (c.high > highPrice) highPrice = c.high;
        if (c.low < lowPrice) lowPrice = c.low;
        volume += c.volume || 0;
      }

      const formingCandle: Candle = {
        time: currentBucket,
        open: firstInBucket.open,
        high: highPrice,
        low: lowPrice,
        close: currentBase.close,
        volume,
      };

      completedCandles.push(formingCandle);
      result = completedCandles;
    }

    this.lastVisibleKey = cacheKey;
    this.lastVisibleResult = result;
    return result;
  }
}

export const dataManager = new DataManager();
