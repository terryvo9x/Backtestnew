import { Candle } from './timeSeries';

export interface ParseResult {
  symbol?: string;
  candles: Candle[];
  detectedMinutes: number;
  detectedTimeframe: string;
}

/**
 * Parse a date/time string strictly as UTC to match UTC timeframe buckets
 * and prevent local-timezone drift (e.g., UTC+7 shifting 4h/D/W candle closes).
 */
function parseTimestampUTC(rawDate: string, rawTime?: string): number {
  const dateClean = rawDate.trim().replace(/^["']|["']$/g, '');

  // Numeric Unix timestamp (seconds or milliseconds)
  if (!rawTime && /^\d{10,13}$/.test(dateClean)) {
    const num = Number(dateClean);
    return num < 10_000_000_000 ? num * 1000 : num;
  }

  // Already includes explicit timezone offset or trailing Z
  if (!rawTime && (/[zZ]$/.test(dateClean) || /[+-]\d{2}:?\d{2}$/.test(dateClean))) {
    const ts = Date.parse(dateClean.replace(/\./g, '-'));
    if (!isNaN(ts)) return ts;
  }

  const combined = rawTime
    ? `${dateClean} ${rawTime.trim().replace(/^["']|["']$/g, '')}`
    : dateClean;

  // Match YYYY.MM.DD / YYYY-MM-DD / YYYY/MM/DD with optional HH:MM(:SS)
  const ymdMatch = combined.match(
    /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]) - 1;
    const day = Number(ymdMatch[3]);
    const hour = Number(ymdMatch[4] || 0);
    const min = Number(ymdMatch[5] || 0);
    const sec = Number(ymdMatch[6] || 0);
    return Date.UTC(year, month, day, hour, min, sec);
  }

  // Fallback to Date.parse with UTC suffix if no timezone present
  const normalized = combined.replace(/\./g, '-').replace(' ', 'T');
  const withZ = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(normalized) ? normalized : `${normalized}Z`;
  const parsed = Date.parse(withZ);
  if (!isNaN(parsed)) return parsed;

  return Date.parse(combined);
}

/**
 * Parses CSV files from MT4, MT5, TradingView, Binance, Investing.com, etc.
 */
export function parseMarketCSV(csvContent: string, fallbackSymbol: string = 'CUSTOM'): ParseResult {
  // Strip UTF-8 BOM if present
  const cleanContent = csvContent.charCodeAt(0) === 0xfeff ? csvContent.slice(1) : csvContent;
  const lines = cleanContent.trim().split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return { candles: [], detectedMinutes: 1, detectedTimeframe: '1m' };
  }

  // Detect delimiter: tab, semicolon, or comma
  const sampleLine = lines[0];
  let delimiter = ',';
  if (sampleLine.includes('\t')) delimiter = '\t';
  else if (sampleLine.includes(';') && (sampleLine.match(/;/g)?.length ?? 0) >= 4) delimiter = ';';

  // Check header
  const headerParts = lines[0]
    .split(delimiter)
    .map((p) => p.trim().toLowerCase().replace(/^["']|["']$/g, ''));
  const hasHeader = headerParts.some(
    (p) => p.includes('date') || p.includes('time') || p.includes('open') || p.includes('close') || p.includes('<')
  );

  let dateIdx = -1;
  let timeIdx = -1;
  let openIdx = -1;
  let highIdx = -1;
  let lowIdx = -1;
  let closeIdx = -1;
  let volIdx = -1;

  if (hasHeader) {
    const hasSeparateDate = headerParts.some((h) => h.replace(/[^a-z0-9]/g, '').includes('date'));
    headerParts.forEach((col, idx) => {
      const clean = col.replace(/[^a-z0-9]/g, '');
      if (clean.includes('datetime') || clean === 'timestamp' || (clean === 'time' && !hasSeparateDate)) {
        if (dateIdx === -1) dateIdx = idx;
      } else if (clean.includes('date')) {
        dateIdx = idx;
      } else if (clean.includes('time')) {
        timeIdx = idx;
      } else if (clean === 'open' || clean === 'o') {
        openIdx = idx;
      } else if (clean === 'high' || clean === 'h') {
        highIdx = idx;
      } else if (clean === 'low' || clean === 'l') {
        lowIdx = idx;
      } else if (clean === 'close' || clean === 'c') {
        closeIdx = idx;
      } else if (clean.includes('vol') || clean === 'v' || clean.includes('tickvol')) {
        if (volIdx === -1) volIdx = idx;
      }
    });
  }

  const dataStart = hasHeader ? 1 : 0;
  const parsedCandles: Candle[] = [];

  for (let i = dataStart; i < lines.length; i++) {
    const rawParts = lines[i].split(delimiter);
    if (rawParts.length < 5) continue;

    let timestamp = NaN;
    let open = NaN;
    let high = NaN;
    let low = NaN;
    let close = NaN;
    let vol = 0;

    if (openIdx !== -1 && highIdx !== -1 && lowIdx !== -1 && closeIdx !== -1) {
      open = parseFloat(rawParts[openIdx]);
      high = parseFloat(rawParts[highIdx]);
      low = parseFloat(rawParts[lowIdx]);
      close = parseFloat(rawParts[closeIdx]);
      if (volIdx !== -1 && rawParts[volIdx]) vol = parseFloat(rawParts[volIdx]) || 0;

      if (timeIdx !== -1 && dateIdx !== -1) {
        timestamp = parseTimestampUTC(rawParts[dateIdx], rawParts[timeIdx]);
      } else if (dateIdx !== -1) {
        timestamp = parseTimestampUTC(rawParts[dateIdx]);
      }
    } else if (rawParts.length >= 6 && isLikelyTime(rawParts[1])) {
      // Standard MT4/MT5 without header: Date, Time, Open, High, Low, Close, Vol
      timestamp = parseTimestampUTC(rawParts[0], rawParts[1]);
      open = parseFloat(rawParts[2]);
      high = parseFloat(rawParts[3]);
      low = parseFloat(rawParts[4]);
      close = parseFloat(rawParts[5]);
      vol = parseFloat(rawParts[6] || '0') || 0;
    } else {
      // Fallback: Timestamp, Open, High, Low, Close, Vol
      timestamp = parseTimestampUTC(rawParts[0]);
      open = parseFloat(rawParts[1]);
      high = parseFloat(rawParts[2]);
      low = parseFloat(rawParts[3]);
      close = parseFloat(rawParts[4]);
      vol = parseFloat(rawParts[5] || '0') || 0;
    }

    if (
      isNaN(timestamp) ||
      isNaN(open) ||
      isNaN(high) ||
      isNaN(low) ||
      isNaN(close)
    ) {
      continue;
    }

    // Normalize inverted wicks in dirty CSV rows
    const safeHigh = Math.max(open, high, low, close);
    const safeLow = Math.min(open, high, low, close);

    parsedCandles.push({
      time: timestamp,
      open,
      high: safeHigh,
      low: safeLow,
      close,
      volume: vol,
    });
  }

  // Sort chronologically only if out of order (fast path for pre-sorted CSVs)
  let needsSort = false;
  for (let i = 1; i < parsedCandles.length; i++) {
    if (parsedCandles[i].time < parsedCandles[i - 1].time) {
      needsSort = true;
      break;
    }
  }
  if (needsSort) {
    parsedCandles.sort((a, b) => a.time - b.time);
  }

  // Remove duplicate timestamps
  const uniqueCandles: Candle[] = [];
  for (let i = 0; i < parsedCandles.length; i++) {
    if (i === 0 || parsedCandles[i].time !== parsedCandles[i - 1].time) {
      uniqueCandles.push(parsedCandles[i]);
    }
  }

  const detectedMinutes = detectCandleMinutes(uniqueCandles);
  const detectedTimeframe = formatTimeframe(detectedMinutes);

  return {
    symbol: fallbackSymbol,
    candles: uniqueCandles,
    detectedMinutes,
    detectedTimeframe,
  };
}

function isLikelyTime(str: string): boolean {
  return /^\d{1,2}:\d{2}(:\d{2})?$/.test(str.trim().replace(/^["']|["']$/g, ''));
}

function detectCandleMinutes(candles: Candle[]): number {
  if (candles.length < 2) return 1;
  const deltas: number[] = [];
  for (let i = 1; i < Math.min(candles.length, 100); i++) {
    const diff = (candles[i].time - candles[i - 1].time) / (60 * 1000);
    if (diff > 0 && diff <= 43200) {
      deltas.push(Math.round(diff));
    }
  }
  if (deltas.length === 0) return 1;
  deltas.sort((a, b) => a - b);
  return deltas[Math.floor(deltas.length / 2)] || 1;
}

function formatTimeframe(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  if (minutes === 60) return '1h';
  if (minutes === 240) return '4h';
  if (minutes === 1440) return 'D';
  if (minutes >= 10080 && minutes < 40000) return 'W';
  if (minutes >= 40000) return 'M';
  return `${Math.round(minutes / 60)}h`;
}

export function parseMT5CSV(csvContent: string): Candle[] {
  return parseMarketCSV(csvContent).candles;
}
