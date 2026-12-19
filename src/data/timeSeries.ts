export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TimeSeries {
  symbol: string;
  timeframe: string;
  candles: Candle[];
}
