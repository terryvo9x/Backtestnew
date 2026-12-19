import { ScaleManager } from '../interaction/state/ScaleManager';
import { ChartTheme } from '../../../system/store/chartStore';

export class IndicatorRenderer {
  public static drawEMA(
    ctx: CanvasRenderingContext2D,
    emaData: number[],
    startIndex: number,
    endIndex: number,
    theme: ChartTheme,
    scale: ScaleManager
  ) {
    if (emaData.length === 0) return;

    const start = Math.max(0, startIndex);
    const end = Math.min(emaData.length - 1, endIndex);

    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    let first = true;
    for (let i = start; i <= end; i++) {
      const val = emaData[i];
      if (val === undefined || isNaN(val)) continue;

      const x = scale.getX(i);
      const y = scale.getY(val);

      if (first) {
        ctx.moveTo(x, y);
        first = false;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
}
