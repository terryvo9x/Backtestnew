import { Candle, getTimeframeMs } from '../../../../data/timeframeUtils';

export class TimeScaleConverter {
  /**
   * Returns a fractional index for a given time in the candles array.
   * This allows drawings and cursor markers to stay at the exact same relative position across timeframes.
   */
  public static getFractionalIndex(time: number, candles: Candle[], timeframe: string): number | undefined {
    if (candles.length === 0) return undefined;

    const tfMs = getTimeframeMs(timeframe);

    // If time is before the first candle
    if (time < candles[0].time) {
      return (time - candles[0].time) / tfMs;
    }

    const lastIdx = candles.length - 1;
    // If time is after or equal to the last candle
    if (time >= candles[lastIdx].time) {
      return lastIdx + (time - candles[lastIdx].time) / tfMs;
    }

    // Binary search for the candle that contains this time
    let low = 0;
    let high = lastIdx;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const c = candles[mid];
      const nextC = candles[mid + 1];

      if (time >= c.time && (!nextC || time < nextC.time)) {
        // Found the bucket. Calculate fractional offset within this candle using the candle's timeframe duration.
        // Capped to < 1 so it doesn't spill into the next candle slot.
        const fraction = Math.min(0.999, Math.max(0, (time - c.time) / tfMs));
        return mid + fraction;
      }

      if (time < c.time) {
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }

    return undefined;
  }

  /**
   * Returns the time for a given index (can be fractional).
   */
  public static getTimeFromIndex(index: number, candles: Candle[], timeframe: string): number {
    if (candles.length === 0) return Date.now();

    const tfMs = getTimeframeMs(timeframe);
    const baseIndex = Math.floor(index);
    const fraction = index - baseIndex;

    if (baseIndex < 0) {
      return candles[0].time + index * tfMs;
    }

    const lastIdx = candles.length - 1;
    if (baseIndex >= lastIdx) {
      const lastCandle = candles[lastIdx];
      return lastCandle.time + (index - lastIdx) * tfMs;
    }

    const c = candles[baseIndex];
    return c.time + fraction * tfMs;
  }
}
