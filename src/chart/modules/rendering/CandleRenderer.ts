import { Candle } from '../../../data/timeframeUtils';
import { ChartTheme } from '../../../system/store/chartStore';
import { ScaleManager } from '../interaction/state/ScaleManager';

export class CandleRenderer {
  public static draw(
    ctx: CanvasRenderingContext2D,
    candles: Candle[],
    startIndex: number,
    endIndex: number,
    theme: ChartTheme,
    scale: ScaleManager,
    candleWidth: number
  ) {
    const start = Math.max(0, startIndex);
    const end = Math.min(candles.length - 1, endIndex);
    if (start > end) return;

    const bodyW = Math.max(1, Math.floor(candleWidth * 0.72));
    const halfBody = bodyW / 2;

    // Batch wicks and bodies by direction for faster rendering on large zoomed-out views
    const drawSide = (isBullSide: boolean, color: string) => {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1;

      ctx.beginPath();
      for (let i = start; i <= end; i++) {
        const candle = candles[i];
        const isBull = candle.close >= candle.open;
        if (isBull !== isBullSide) continue;

        const x = Math.floor(scale.getX(i)) + 0.5;
        const highY = Math.round(scale.getY(candle.high));
        const lowY = Math.round(scale.getY(candle.low));
        ctx.moveTo(x, highY);
        ctx.lineTo(x, lowY);
      }
      ctx.stroke();

      for (let i = start; i <= end; i++) {
        const candle = candles[i];
        const isBull = candle.close >= candle.open;
        if (isBull !== isBullSide) continue;

        const x = Math.floor(scale.getX(i));
        const openY = scale.getY(candle.open);
        const closeY = scale.getY(candle.close);
        const bodyTop = Math.round(Math.min(openY, closeY));
        const bodyHeight = Math.max(1, Math.round(Math.abs(openY - closeY)));
        const bodyX = Math.round(x - halfBody);

        ctx.fillRect(bodyX, bodyTop, bodyW, bodyHeight);
      }
    };

    drawSide(true, theme.bullColor);
    drawSide(false, theme.bearColor);
  }
}
