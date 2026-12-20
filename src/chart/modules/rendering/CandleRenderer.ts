import { Candle } from '../../../data/timeframeUtils';
import { ChartTheme } from '../../../system/store/chartStore';
import { ScaleManager } from '../interaction/state/ScaleManager';

const DOJI_COLOR = '#787b86';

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

    // Keep body width odd (>= 3) so the 1px wick sits dead-center inside every candle body
    let bodyW = Math.max(1, Math.floor(candleWidth * 0.72));
    if (bodyW >= 3 && bodyW % 2 === 0) {
      bodyW -= 1;
    }
    const halfFloor = Math.floor(bodyW / 2);

    const drawSide = (side: 'bull' | 'bear' | 'doji', color: string) => {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1;

      // Pass 1: wicks
      ctx.beginPath();
      for (let i = start; i <= end; i++) {
        const candle = candles[i];
        const candleSide =
          candle.close > candle.open ? 'bull' : candle.close < candle.open ? 'bear' : 'doji';
        if (candleSide !== side) continue;

        const centerPx = Math.floor(scale.getX(i));
        const openY = scale.getY(candle.open);
        const closeY = scale.getY(candle.close);
        const bodyTop = Math.round(Math.min(openY, closeY));
        const bodyBottom = Math.max(bodyTop + 1, Math.round(Math.max(openY, closeY)));

        const wickX = centerPx + 0.5;
        const highY = Math.min(Math.round(scale.getY(candle.high)), bodyTop);
        const lowY = Math.max(Math.round(scale.getY(candle.low)), bodyBottom);

        ctx.moveTo(wickX, highY);
        ctx.lineTo(wickX, lowY);
      }
      ctx.stroke();

      // Pass 2: bodies
      for (let i = start; i <= end; i++) {
        const candle = candles[i];
        const candleSide =
          candle.close > candle.open ? 'bull' : candle.close < candle.open ? 'bear' : 'doji';
        if (candleSide !== side) continue;

        const centerPx = Math.floor(scale.getX(i));
        const openY = scale.getY(candle.open);
        const closeY = scale.getY(candle.close);
        const bodyTop = Math.round(Math.min(openY, closeY));
        const bodyHeight = Math.max(1, Math.round(Math.abs(openY - closeY)));
        const bodyX = centerPx - halfFloor;

        ctx.fillRect(bodyX, bodyTop, bodyW, bodyHeight);
      }
    };

    drawSide('bull', theme.bullColor);
    drawSide('bear', theme.bearColor);
    drawSide('doji', DOJI_COLOR);
  }
}
