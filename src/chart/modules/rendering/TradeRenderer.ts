import { Position } from '../../../system/store/tradeStore';
import { ChartTheme } from '../../../system/store/chartStore';
import { ScaleManager } from '../interaction/state/ScaleManager';
import { formatPrice } from '../../../data/timeframeUtils';
import { isDarkColor } from './GridRenderer';

export interface PositionLabelLayout {
  labelX: number;
  labelY: number;
  labelW: number;
  labelH: number;
  closeX: number;
  closeW: number;
  nameW: number;
  pnlW: number;
  labelText: string;
  pnlText: string;
}

export class TradeRenderer {
  private static readonly FONT = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  /**
   * Single source of truth for label geometry — shared between rendering and mouse hit-testing
   * so clicking the close (X) button matches pixel-for-pixel.
   */
  public static getLabelLayout(
    ctx: CanvasRenderingContext2D,
    label: string,
    price: number,
    y: number,
    chartWidth: number,
    precision: number,
    pnl?: number,
    hasCloseButton: boolean = false
  ): PositionLabelLayout {
    ctx.font = this.FONT;
    const labelText = `${label} ${formatPrice(price, precision)}`;
    const pnlText = pnl !== undefined ? `${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}` : '';

    const nameW = ctx.measureText(labelText).width + 12;
    const pnlW = pnlText ? ctx.measureText(pnlText).width + 12 : 0;
    const closeW = hasCloseButton ? 20 : 0;
    const labelW = Math.ceil(nameW + pnlW + closeW);
    const labelH = 20;
    const labelX = Math.round(chartWidth - labelW - 8);
    const labelY = Math.round(y - labelH / 2);
    const closeX = labelX + nameW + pnlW;

    return { labelX, labelY, labelW, labelH, closeX, closeW, nameW, pnlW, labelText, pnlText };
  }

  public static draw(
    ctx: CanvasRenderingContext2D,
    positions: Position[],
    scale: ScaleManager,
    theme: ChartTheme,
    chartWidth: number,
    chartHeight: number
  ) {
    if (positions.length === 0) return;

    const isDark = isDarkColor(theme.backgroundColor);
    const precision = scale.precision;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, chartWidth, chartHeight);
    ctx.clip();

    for (const pos of positions) {
      const isPending = pos.status === 'PENDING';
      const entryColor = isPending ? '#f59e0b' : theme.accentColor;
      const entryLabel = isPending ? `${pos.type} LMT` : pos.type;

      const drawPosLine = (
        y: number,
        label: string,
        price: number,
        color: string,
        pnl?: number,
        hasCloseButton?: boolean
      ) => {
        if (y < -20 || y > chartHeight + 20) return;
        const lineY = Math.round(y) + 0.5;

        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash(isPending && hasCloseButton ? [3, 3] : [5, 3]);
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.moveTo(0, lineY);
        ctx.lineTo(chartWidth, lineY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1.0;

        const layout = this.getLabelLayout(
          ctx,
          label,
          price,
          y,
          chartWidth,
          precision,
          pnl,
          Boolean(hasCloseButton)
        );

        // Label container
        ctx.fillStyle = isDark ? '#1e222d' : '#ffffff';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(layout.labelX, layout.labelY, layout.labelW, layout.labelH, 3);
        ctx.fill();

        // PnL tinted segment
        if (layout.pnlText) {
          ctx.fillStyle = color;
          ctx.beginPath();
          if (hasCloseButton) {
            ctx.rect(layout.labelX + layout.nameW, layout.labelY + 1, layout.pnlW, layout.labelH - 2);
          } else {
            ctx.roundRect(layout.labelX + layout.nameW, layout.labelY + 1, layout.pnlW - 1, layout.labelH - 2, [0, 2, 2, 0]);
          }
          ctx.fill();
        }

        // Close button segment
        if (hasCloseButton) {
          const cx = layout.closeX + layout.closeW / 2;
          const cy = layout.labelY + layout.labelH / 2;
          ctx.fillStyle = isDark ? '#2a2e39' : '#f0f3fa';
          ctx.beginPath();
          ctx.roundRect(layout.closeX, layout.labelY + 1, layout.closeW - 1, layout.labelH - 2, [0, 2, 2, 0]);
          ctx.fill();

          ctx.strokeStyle = theme.textColor;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cx - 3, cy - 3);
          ctx.lineTo(cx + 3, cy + 3);
          ctx.moveTo(cx + 3, cy - 3);
          ctx.lineTo(cx - 3, cy + 3);
          ctx.stroke();
        }

        // Outer border drawn cleanly on top
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(layout.labelX + 0.5, layout.labelY + 0.5, layout.labelW - 1, layout.labelH - 1, 3);
        ctx.stroke();

        // Text
        ctx.font = this.FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = theme.textColor;
        ctx.fillText(layout.labelText, layout.labelX + 6, layout.labelY + layout.labelH / 2 + 0.5);

        if (layout.pnlText) {
          ctx.fillStyle = '#ffffff';
          ctx.fillText(
            layout.pnlText,
            layout.labelX + layout.nameW + 6,
            layout.labelY + layout.labelH / 2 + 0.5
          );
        }
      };

      const entryY = scale.getY(pos.entryPrice);
      drawPosLine(entryY, entryLabel, pos.entryPrice, entryColor, isPending ? undefined : pos.pnl, true);

      if (pos.sl !== undefined) {
        const slY = scale.getY(pos.sl);
        const slPnl =
          pos.type === 'BUY'
            ? (pos.sl - pos.entryPrice) * pos.size
            : (pos.entryPrice - pos.sl) * pos.size;
        drawPosLine(slY, 'SL', pos.sl, theme.bearColor, slPnl, false);
      }

      if (pos.tp !== undefined) {
        const tpY = scale.getY(pos.tp);
        const tpPnl =
          pos.type === 'BUY'
            ? (pos.tp - pos.entryPrice) * pos.size
            : (pos.entryPrice - pos.tp) * pos.size;
        drawPosLine(tpY, 'TP', pos.tp, theme.bullColor, tpPnl, false);
      }
    }

    ctx.restore();
  }
}
