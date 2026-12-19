import { Candle } from './timeSeries';

export interface MarketDataset {
  id: string;
  symbol: string;
  name: string;
  fileName?: string;
  candles: Candle[];
  baseTimeframe: string; // '1m' | '5m' | '15m' | '1h' | '4h' | '1d'
  baseMinutes: number;
}

/**
 * Generates realistic candlestick data using geometric Brownian motion with trending & ranging regimes.
 */
export function generateRealisticCandles(
  symbol: string,
  basePrice: number,
  volatility: number,
  totalCandles: number = 15000,
  intervalMinutes: number = 1
): Candle[] {
  const candles: Candle[] = [];
  const intervalMs = intervalMinutes * 60 * 1000;
  const startTime = Date.now() - totalCandles * intervalMs;

  let currentPrice = basePrice;
  let trendDirection = (Math.random() - 0.5) * 2; // -1 to 1
  let trendDuration = Math.floor(Math.random() * 200) + 100;
  let trendStep = 0;

  for (let i = 0; i < totalCandles; i++) {
    const candleTime = startTime + i * intervalMs;

    // Change market regime periodically (trends, pullbacks, ranges)
    trendStep++;
    if (trendStep > trendDuration) {
      trendDirection = (Math.random() - 0.5) * 2.2;
      trendDuration = Math.floor(Math.random() * 300) + 100;
      trendStep = 0;
    }

    // Micro noise + trend drift
    const drift = trendDirection * volatility * 0.15;
    const noise = (Math.random() - 0.5) * volatility;
    const delta = drift + noise;

    const open = currentPrice;
    let close = open + delta;

    // Ensure price stays positive
    if (close <= basePrice * 0.2) close = basePrice * 0.2;

    const maxOC = Math.max(open, close);
    const minOC = Math.min(open, close);

    const upperWick = Math.random() * volatility * 0.8;
    const lowerWick = Math.random() * volatility * 0.8;

    const high = maxOC + upperWick;
    const low = Math.max(0.00001, minOC - lowerWick);

    const volume = Math.floor(Math.random() * 500) + 50;

    candles.push({
      time: candleTime,
      open: Number(open.toFixed(symbol === 'EURUSD' || symbol === 'GBPUSD' ? 5 : 2)),
      high: Number(high.toFixed(symbol === 'EURUSD' || symbol === 'GBPUSD' ? 5 : 2)),
      low: Number(low.toFixed(symbol === 'EURUSD' || symbol === 'GBPUSD' ? 5 : 2)),
      close: Number(close.toFixed(symbol === 'EURUSD' || symbol === 'GBPUSD' ? 5 : 2)),
      volume,
    });

    currentPrice = close;
  }

  return candles;
}

export function createDefaultDatasets(): MarketDataset[] {
  return [
    {
      id: 'default-xauusd',
      symbol: 'XAUUSD',
      name: 'Vàng (Gold / USD)',
      candles: generateRealisticCandles('XAUUSD', 2340.5, 0.95, 18000, 1),
      baseTimeframe: '1m',
      baseMinutes: 1,
    },
    {
      id: 'default-eurusd',
      symbol: 'EURUSD',
      name: 'EUR / USD (Forex)',
      candles: generateRealisticCandles('EURUSD', 1.0850, 0.00028, 18000, 1),
      baseTimeframe: '1m',
      baseMinutes: 1,
    },
    {
      id: 'default-btcusd',
      symbol: 'BTCUSD',
      name: 'Bitcoin / USD (Crypto)',
      candles: generateRealisticCandles('BTCUSD', 64200, 48.0, 18000, 1),
      baseTimeframe: '1m',
      baseMinutes: 1,
    },
    {
      id: 'default-gbpusd',
      symbol: 'GBPUSD',
      name: 'GBP / USD (Cable)',
      candles: generateRealisticCandles('GBPUSD', 1.2680, 0.00032, 18000, 1),
      baseTimeframe: '1m',
      baseMinutes: 1,
    },
  ];
}
