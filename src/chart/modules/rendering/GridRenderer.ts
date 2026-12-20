import { ChartTheme } from '../../../system/store/chartStore';
import { ScaleManager } from '../interaction/state/ScaleManager';
import { Candle, formatPrice } from '../../../data/timeframeUtils';

export const PRICE_AXIS_WIDTH = 66;
export const TIME_AXIS_HEIGHT = 28;

export class GridRenderer {
  public static draw(
    ctx: CanvasRenderingContext2D,
    dimensions: { width: number; height: number },
    theme: ChartTheme,
    scale: ScaleManager,
    visibleCandles: Candle[],
    viewState: { scaleX: number; scaleY: number; offsetX: number; offsetY: number },
    timeframe: string
  ) {
    const { width, height } = dimensions;
    const chartWidth = Math.max(0, width - PRICE_AXIS_WIDTH);
    const chartHeight = Math.max(0, height - TIME_AXIS_HEIGHT);
    const isDark = isDarkColor(theme.backgroundColor);

    // Subtle hairline grid lines (TradingView style)
    ctx.strokeStyle = theme.gridColor;
    ctx.lineWidth = 1;

    // Horizontal grid lines (Price)
    const minPrice = scale.getPrice(chartHeight);
    const maxPrice = scale.getPrice(0);
    const range = maxPrice - minPrice;

    let priceStep = 1;
    let startPrice = minPrice;

    if (range > 0 && isFinite(range)) {
      const targetSteps = Math.max(4, Math.min(10, Math.floor(chartHeight / 55)));
      const rawStep = range / targetSteps;
      const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
      const res = rawStep / magnitude;
      if (res < 1.5) priceStep = 1 * magnitude;
      else if (res < 3) priceStep = 2 * magnitude;
      else if (res < 7) priceStep = 5 * magnitude;
      else priceStep = 10 * magnitude;

      startPrice = Math.ceil(minPrice / priceStep) * priceStep;
      const maxIter = 50;
      let count = 0;

      ctx.beginPath();
      for (let p = startPrice; p <= maxPrice && count < maxIter; p += priceStep, count++) {
        const y = Math.round(scale.getY(p)) + 0.5;
        if (y < 0 || y > chartHeight) continue;
        ctx.moveTo(0, y);
        ctx.lineTo(chartWidth, y);
      }
      ctx.stroke();
    }

    // Vertical grid lines (Time) — adaptive pixel spacing (~100px apart minimum)
    const startIdx = Math.max(0, scale.getIndex(0) - 1);
    const endIdx = Math.min(visibleCandles.length - 1, scale.getIndex(chartWidth) + 1);
    const minPixelsBetweenLabels = 96;
    const rawBars = Math.max(1, Math.ceil(minPixelsBetweenLabels / Math.max(0.5, viewState.scaleX)));
    const gridDensity = niceStep(rawBars);

    ctx.beginPath();
    const firstGridIdx = Math.ceil(startIdx / gridDensity) * gridDensity;
    for (let i = firstGridIdx; i <= endIdx; i += gridDensity) {
      const x = Math.floor(scale.getX(i)) + 0.5;
      if (x < 0 || x > chartWidth) continue;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, chartHeight);
    }
    ctx.stroke();

    // Axes solid backgrounds
    ctx.fillStyle = theme.backgroundColor;
    ctx.fillRect(chartWidth, 0, PRICE_AXIS_WIDTH, height);
    ctx.fillRect(0, chartHeight, width, TIME_AXIS_HEIGHT);

    // Axis separator lines
    ctx.strokeStyle = isDark ? '#2a2e39' : '#e0e3eb';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chartWidth + 0.5, 0);
    ctx.lineTo(chartWidth + 0.5, height);
    ctx.moveTo(0, chartHeight + 0.5);
    ctx.lineTo(width, chartHeight + 0.5);
    ctx.stroke();

    // Price labels (tabular mono aesthetic)
    ctx.fillStyle = isDark ? '#9598a1' : '#5d606b';
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    if (range > 0 && isFinite(range)) {
      let count = 0;
      for (let p = startPrice; p <= maxPrice && count < 50; p += priceStep, count++) {
        const y = scale.getY(p);
        if (y < 10 || y > chartHeight - 10) continue;
        ctx.fillText(formatPrice(p, scale.precision), chartWidth + 6, y);
      }
    }

    // Time labels (UTC aligned, clean TradingView day/month transitions)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelY = chartHeight + TIME_AXIS_HEIGHT / 2;
    let lastDayKey = '';
    const isIntraday = timeframe.endsWith('m') || timeframe.endsWith('h');

    for (let i = firstGridIdx; i <= endIdx; i += gridDensity) {
      const x = scale.getX(i);
      if (x < 34 || x > chartWidth - 34) continue;
      const candle = visibleCandles[i];
      if (!candle) continue;

      const d = new Date(candle.time);
      const dayKey = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
      const isNewDay = dayKey !== lastDayKey;
      lastDayKey = dayKey;

      let label: string;
      if (!isIntraday) {
        if (timeframe === 'M') {
          label = `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
        } else {
          label = `${String(d.getUTCDate()).padStart(2, '0')} ${MONTH_NAMES[d.getUTCMonth()]}`;
        }
        ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      } else if (isNewDay) {
        label = `${String(d.getUTCDate()).padStart(2, '0')} ${MONTH_NAMES[d.getUTCMonth()]}`;
        ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      } else {
        label = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
        ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      }

      ctx.fillStyle = isNewDay && isIntraday ? theme.textColor : (isDark ? '#9598a1' : '#5d606b');
      ctx.fillText(label, x, labelY);
    }
  }
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function niceStep(raw: number): number {
  const candidates = [1, 2, 4, 5, 6, 10, 12, 15, 20, 24, 30, 50, 60, 100, 120, 200, 500, 1000];
  for (const c of candidates) {
    if (c >= raw) return c;
  }
  return Math.ceil(raw / 500) * 500;
}

export function isDarkColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma < 128;
}
