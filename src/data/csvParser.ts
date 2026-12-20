import { Candle } from './timeSeries';

export interface ParseResult {
  symbol?: string;
  candles: Candle[];
  detectedMinutes: number;
  detectedTimeframe: string;
}

function splitCSVLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function cleanNumber(raw?: string): number {
  if (!raw) return NaN;
  const cleaned = raw.trim().replace(/^["']|["']$/g, '').replace(/,/g, '');
  if (cleaned === '') return NaN;
  return parseFloat(cleaned);
}

/**
 * Parse a date/time string strictly as UTC to match UTC timeframe buckets
 * and prevent local-timezone drift (e.g., UTC+7 shifting 4h/D/W candle closes).
 */
function parseTimestampUTC(rawDate: string, rawTime?: string): number {
  const dateClean = rawDate.trim().replace(/^["']|["']$/g, '');
  const timeClean = rawTime ? rawTime.trim().replace(/^["']|["']$/g, '') : '';

  // Numeric Unix timestamp (seconds or milliseconds)
  if (!timeClean && /^\d{10,13}$/.test(dateClean)) {
    const num = Number(dateClean);
    return num < 10_000_000_000 ? num * 1000 : num;
  }

  // Already includes explicit timezone offset or trailing Z (preserve fractional seconds!)
  if (!timeClean && (/[zZ]$/.test(dateClean) || /[+-]\d{2}:?\d{2}$/.test(dateClean))) {
    const dateDotsFixed = dateClean.replace(/^(\d{4})\.(\d{1,2})\.(\d{1,2})/, '$1-$2-$3');
    const ts = Date.parse(dateDotsFixed);
    if (!isNaN(ts)) return ts;
  }

  const combined = timeClean ? `${dateClean} ${timeClean}` : dateClean;

  // Match compact YYYYMMDD with optional HHMMSS / HHMM / HH:MM(:SS)
  const compactMatch = combined.match(
    /^(\d{4})(\d{2})(\d{2})(?:[T\s]+(?:(\d{2}):(\d{2})(?::(\d{2}))?|(\d{2})(\d{2})(\d{2})?))?$/
  );
  if (compactMatch) {
    const year = Number(compactMatch[1]);
    const month = Number(compactMatch[2]) - 1;
    const day = Number(compactMatch[3]);
    const hour = Number(compactMatch[4] ?? compactMatch[7] ?? 0);
    const min = Number(compactMatch[5] ?? compactMatch[8] ?? 0);
    const sec = Number(compactMatch[6] ?? compactMatch[9] ?? 0);
    return Date.UTC(year, month, day, hour, min, sec);
  }

  // Match YYYY.MM.DD / YYYY-MM-DD / YYYY/MM/DD with optional HH:MM(:SS(.ms))
  const ymdMatch = combined.match(
    /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?/
  );
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]) - 1;
    const day = Number(ymdMatch[3]);
    const hour = Number(ymdMatch[4] || 0);
    const min = Number(ymdMatch[5] || 0);
    const sec = Number(ymdMatch[6] || 0);
    const ms = Number((ymdMatch[7] || '0').padEnd(3, '0'));
    return Date.UTC(year, month, day, hour, min, sec, ms);
  }

  // Match DD.MM.YYYY / DD/MM/YYYY / DD-MM-YYYY (Dukascopy, Investing.com, European MT4)
  const dmyMatch = combined.match(
    /^(\d{1,2})([.\-/])(\d{1,2})\2(\d{4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?/
  );
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const sep = dmyMatch[2];
    const second = Number(dmyMatch[3]);
    const year = Number(dmyMatch[4]);
    const hour = Number(dmyMatch[5] || 0);
    const min = Number(dmyMatch[6] || 0);
    const sec = Number(dmyMatch[7] || 0);
    const ms = Number((dmyMatch[8] || '0').padEnd(3, '0'));
    // Unambiguous MM/DD when second > 12; otherwise DD.MM.YYYY for dotted FX dates & default
    const isMDY = sep !== '.' && first <= 12 && second > 12;
    const day = isMDY ? second : first;
    const month = (isMDY ? first : second) - 1;
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return Date.UTC(year, month, day, hour, min, sec, ms);
    }
  }

  // Strict UTC fallback (never convert implicitly using browser local timezone)
  const normalized = combined
    .replace(/^(\d{4})\.(\d{1,2})\.(\d{1,2})/, '$1-$2-$3')
    .replace(' ', 'T');
  const withZ = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(normalized) ? normalized : `${normalized}Z`;
  const parsed = Date.parse(withZ);
  return !isNaN(parsed) ? parsed : NaN;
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
  const headerParts = splitCSVLine(lines[0], delimiter).map((p) =>
    p.toLowerCase().replace(/^["']|["']$/g, '')
  );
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
      if (
        clean.includes('datetime') ||
        clean === 'timestamp' ||
        (!hasSeparateDate && clean.includes('time'))
      ) {
        if (dateIdx === -1) dateIdx = idx;
      } else if (clean.includes('date')) {
        if (dateIdx === -1) dateIdx = idx;
      } else if (clean.includes('time')) {
        if (timeIdx === -1) timeIdx = idx;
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
    const rawParts = splitCSVLine(lines[i], delimiter);
    if (rawParts.length < 5) continue;

    let timestamp = NaN;
    let open = NaN;
    let high = NaN;
    let low = NaN;
    let close = NaN;
    let vol = 0;

    if (openIdx !== -1 && highIdx !== -1 && lowIdx !== -1 && closeIdx !== -1) {
      open = cleanNumber(rawParts[openIdx]);
      high = cleanNumber(rawParts[highIdx]);
      low = cleanNumber(rawParts[lowIdx]);
      close = cleanNumber(rawParts[closeIdx]);
      if (volIdx !== -1 && rawParts[volIdx]) vol = cleanNumber(rawParts[volIdx]) || 0;

      if (timeIdx !== -1 && dateIdx !== -1) {
        timestamp = parseTimestampUTC(rawParts[dateIdx], rawParts[timeIdx]);
      } else if (dateIdx !== -1) {
        timestamp = parseTimestampUTC(rawParts[dateIdx]);
      }
    } else if (rawParts.length >= 6 && isLikelyTime(rawParts[1])) {
      // Standard MT4/MT5 without header: Date, Time, Open, High, Low, Close, Vol
      timestamp = parseTimestampUTC(rawParts[0], rawParts[1]);
      open = cleanNumber(rawParts[2]);
      high = cleanNumber(rawParts[3]);
      low = cleanNumber(rawParts[4]);
      close = cleanNumber(rawParts[5]);
      vol = cleanNumber(rawParts[6]) || 0;
    } else {
      // Fallback: Timestamp, Open, High, Low, Close, Vol
      timestamp = parseTimestampUTC(rawParts[0]);
      open = cleanNumber(rawParts[1]);
      high = cleanNumber(rawParts[2]);
      low = cleanNumber(rawParts[3]);
      close = cleanNumber(rawParts[4]);
      vol = cleanNumber(rawParts[5]) || 0;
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
  const clean = str.trim().replace(/^["']|["']$/g, '');
  return /^\d{1,2}:\d{2}(:\d{2})?$/.test(clean) || /^\d{4}(\d{2})?$/.test(clean);
}

function detectCandleMinutes(candles: Candle[]): number {
  if (candles.length < 2) return 1;
  const deltas: number[] = [];
  for (let i = 1; i < Math.min(candles.length, 100); i++) {
    const diff = (candles[i].time - candles[i - 1].time) / (60 * 1000);
    // Include 31-day months (44640 mins)
    if (diff > 0 && diff <= 46080) {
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
