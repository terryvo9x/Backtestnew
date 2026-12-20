import { Drawing, ChartTheme } from '../../../system/store/chartStore';
import { ScaleManager } from '../interaction/state/ScaleManager';
import { Candle, formatPrice } from '../../../data/timeframeUtils';
import {
  HitTestEngine,
  DEFAULT_FIB_LEVELS,
  MIN_FIB_WIDTH,
  getFibLevels,
} from '../interaction/HitTestEngine';
import { TimeScaleConverter } from '../interaction/state/TimeScaleConverter';

export { DEFAULT_FIB_LEVELS };

function hexToRgba(hex: string, alpha: number): string {
  if (!hex.startsWith('#')) return hex;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export class DrawingRenderer {
  public static draw(
    ctx: CanvasRenderingContext2D,
    drawings: Drawing[],
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    selectedId: string | null,
    theme: ChartTheme,
    hoveredId?: string | null,
    activeCreatingId?: string | null
  ) {
    drawings.forEach((drawing) => {
      const isSelected = drawing.id === selectedId;
      const isHovered = Boolean(hoveredId && drawing.id === hoveredId);
      const isCreating = Boolean(activeCreatingId && drawing.id === activeCreatingId);
      const isActive = isSelected || isHovered || isCreating;

      this.drawDrawing(ctx, drawing, scale, candles, timeframe, theme, isActive);
      if (isSelected) {
        this.drawHandles(ctx, drawing, scale, candles, timeframe, theme);
      }
    });
  }

  private static getXFromPoint(
    p: { time?: number; index?: number },
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string
  ): number | undefined {
    if (p.time !== undefined) {
      const fIdx = TimeScaleConverter.getFractionalIndex(p.time, candles, timeframe);
      if (fIdx !== undefined) return scale.getX(fIdx);
    }
    if (p.index !== undefined) {
      return scale.getX(p.index);
    }
    return undefined;
  }

  private static drawDrawing(
    ctx: CanvasRenderingContext2D,
    drawing: Drawing,
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    theme: ChartTheme,
    isActive: boolean = false
  ) {
    const p1 = drawing.points[0];
    const p2 = drawing.points[1];
    if (!p1 || p1.price === undefined) return;

    const y1 = scale.getY(p1.price);

    if (drawing.type === 'hline') {
      ctx.strokeStyle = drawing.color || theme.accentColor;
      ctx.lineWidth = drawing.lineWidth || 1.5;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(y1) + 0.5);
      ctx.lineTo(scale.chartWidth, Math.round(y1) + 0.5);
      ctx.stroke();

      if (isActive) {
        ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
        const priceText = formatPrice(p1.price, scale.precision);
        const tw = ctx.measureText(priceText).width + 8;
        ctx.fillStyle = drawing.color || theme.accentColor;
        ctx.fillRect(scale.chartWidth - tw - 4, Math.round(y1) - 18, tw, 16);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(priceText, scale.chartWidth - tw / 2 - 4, Math.round(y1) - 10);
      }
      return;
    }

    const x1 = this.getXFromPoint(p1, scale, candles, timeframe);
    if (x1 === undefined) return;

    if (drawing.type === 'trendline' && p2 && p2.price !== undefined) {
      const x2 = this.getXFromPoint(p2, scale, candles, timeframe);
      if (x2 === undefined) return;
      const y2 = scale.getY(p2.price);
      ctx.strokeStyle = drawing.color || theme.accentColor;
      ctx.lineWidth = drawing.lineWidth || 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      return;
    }

    if (drawing.type === 'rectangle' && p2 && p2.price !== undefined) {
      const x2 = this.getXFromPoint(p2, scale, candles, timeframe);
      if (x2 === undefined) return;
      const y2 = scale.getY(p2.price);
      const borderColor = drawing.color || theme.accentColor;
      const opacity = drawing.opacity ?? 0.16;
      const fillBase = drawing.backgroundColor || borderColor;

      ctx.fillStyle = fillBase.startsWith('#') ? hexToRgba(fillBase, opacity) : fillBase;
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = drawing.lineWidth || 1;
      ctx.beginPath();
      ctx.rect(x1, y1, x2 - x1, y2 - y1);
      ctx.fill();
      ctx.stroke();

      if (drawing.text) {
        ctx.save();
        const leftX = Math.min(x1, x2);
        const topY = Math.min(y1, y2);
        const rectW = Math.abs(x2 - x1);
        const rectH = Math.abs(y2 - y1);
        const fontSize = drawing.fontSize || 10;
        ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        const padX = 5;
        const badgeH = fontSize + 6;
        const tw = ctx.measureText(drawing.text).width + padX * 2;
        const rightEdge = leftX + rectW;
        const badgeX =
          rectW >= tw + 8
            ? Math.max(leftX + 4, Math.min(rightEdge - tw - 4, 4))
            : leftX + 4;
        const badgeY = rectH >= badgeH + 6 ? topY + 4 : topY + (rectH - badgeH) / 2;

        ctx.fillStyle = borderColor;
        ctx.beginPath();
        ctx.roundRect(badgeX, badgeY, tw, badgeH, 3);
        ctx.fill();

        const isLightBorder =
          borderColor.toLowerCase() === '#ffffff' || borderColor.toLowerCase() === '#f59e0b';
        ctx.fillStyle = isLightBorder ? '#131722' : '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(drawing.text, badgeX + padX, badgeY + badgeH / 2 + 0.5);
        ctx.restore();
      }
      return;
    }

    if (drawing.type === 'fibonacci' && p2 && p2.price !== undefined) {
      const x2 = this.getXFromPoint(p2, scale, candles, timeframe);
      if (x2 === undefined) return;
      this.drawFibonacci(ctx, drawing, x1, x2, p1.price, p2.price, scale, theme);
      return;
    }

    if (drawing.type === 'text' || drawing.type === 'callout') {
      this.drawTextOrCallout(ctx, drawing, scale, candles, timeframe, theme);
      return;
    }

    if (drawing.type === 'long' || drawing.type === 'short') {
      this.drawLongShort(ctx, drawing, scale, candles, timeframe, theme, isActive);
    }
  }

  private static drawFibonacci(
    ctx: CanvasRenderingContext2D,
    drawing: Drawing,
    x1: number,
    x2: number,
    price1: number,
    price2: number,
    scale: ScaleManager,
    theme: ChartTheme
  ) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const extendRight = Boolean(drawing.settings?.extendRight);
    const rightX = extendRight
      ? Math.max(scale.chartWidth, maxX)
      : Math.max(maxX, minX + MIN_FIB_WIDTH);
    const width = rightX - minX;
    const diff = price2 - price1;
    const zoneAlpha = drawing.opacity !== undefined ? Math.min(0.35, drawing.opacity * 0.4) : 0.065;

    // Sort enabled levels ascending so shaded zones never invert or overlap
    const enabledLevels = getFibLevels(drawing)
      .filter((l) => l.enabled)
      .sort((a, b) => a.level - b.level);

    ctx.save();

    // Anchor trend diagonal (dashed)
    const y1 = scale.getY(price1);
    const y2 = scale.getY(price2);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = drawing.color || '#787b86';
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Subtle shaded zones between consecutive sorted levels
    for (let i = 0; i < enabledLevels.length - 1; i++) {
      const cur = enabledLevels[i];
      const next = enabledLevels[i + 1];
      const curY = scale.getY(price2 - diff * cur.level);
      const nextY = scale.getY(price2 - diff * next.level);
      ctx.fillStyle = hexToRgba(next.color || '#2962ff', zoneAlpha);
      ctx.fillRect(minX, Math.min(curY, nextY), width, Math.abs(nextY - curY));
    }

    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    const labelBg = hexToRgba(theme.backgroundColor, 0.82);

    enabledLevels.forEach((lvl) => {
      const price = price2 - diff * lvl.level;
      const y = Math.round(scale.getY(price)) + 0.5;
      const lineColor = lvl.color || drawing.color || '#787b86';
      const isGolden = Math.abs(lvl.level - 0.618) < 0.001 || Math.abs(lvl.level - 0.5) < 0.001;

      ctx.strokeStyle = lineColor;
      ctx.lineWidth = isGolden ? Math.max(1.5, drawing.lineWidth || 1) : drawing.lineWidth || 1;
      ctx.beginPath();
      ctx.moveTo(minX, y);
      ctx.lineTo(rightX, y);
      ctx.stroke();

      // Readable label with subtle backdrop so candles never obscure the price
      const text = `${lvl.level} (${formatPrice(price, scale.precision)})`;
      const tw = ctx.measureText(text).width + 6;
      const labelX = Math.max(2, Math.min(scale.chartWidth - tw - 4, minX + 4));
      const labelY = y - 9;

      ctx.fillStyle = labelBg;
      ctx.fillRect(labelX - 2, labelY - 6, tw, 12);
      ctx.fillStyle = lineColor;
      ctx.fillText(text, labelX + 1, labelY);
    });

    ctx.restore();
  }

  private static drawBubbleLabel(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    targetX: number,
    targetY: number,
    fontSize: number = 10,
    bgColor: string = '#1e222d',
    textColor: string = '#ffffff'
  ) {
    ctx.save();
    ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    const paddingX = 7;
    const paddingY = 4;
    const lines = text.split('\n');
    const lineHeight = fontSize * 1.3;

    let maxLineWidth = 0;
    lines.forEach((line) => {
      const width = ctx.measureText(line).width;
      if (width > maxLineWidth) maxLineWidth = width;
    });

    const w = maxLineWidth + paddingX * 2;
    const h = lines.length * lineHeight + paddingY * 2;
    const bx = x - w / 2;
    const by = y - h / 2;

    ctx.fillStyle = bgColor;
    ctx.beginPath();
    const angle = Math.atan2(targetY - y, targetX - x);
    const baseSize = 6;
    ctx.moveTo(targetX, targetY);
    ctx.lineTo(x + Math.cos(angle + Math.PI / 2) * baseSize, y + Math.sin(angle + Math.PI / 2) * baseSize);
    ctx.lineTo(x + Math.cos(angle - Math.PI / 2) * baseSize, y + Math.sin(angle - Math.PI / 2) * baseSize);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(bx, by, w, h, 4);
    ctx.fill();

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    lines.forEach((line, i) => {
      ctx.fillText(line, x, by + paddingY + i * lineHeight);
    });
    ctx.restore();
  }

  private static drawTextOrCallout(
    ctx: CanvasRenderingContext2D,
    drawing: Drawing,
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    theme: ChartTheme
  ) {
    const p1 = drawing.points[0];
    const p2 = drawing.points[1] || p1;
    if (!p1 || !p2 || p1.price === undefined || p2.price === undefined) return;

    const x1 = this.getXFromPoint(p1, scale, candles, timeframe);
    const x2 = this.getXFromPoint(p2, scale, candles, timeframe);
    if (x1 === undefined || x2 === undefined) return;

    const y1 = scale.getY(p1.price);
    const y2 = scale.getY(p2.price);

    if (drawing.type === 'callout') {
      this.drawBubbleLabel(
        ctx,
        drawing.text || 'Callout',
        x2,
        y2,
        x1,
        y1,
        drawing.fontSize || 12,
        drawing.backgroundColor || theme.accentColor,
        '#ffffff'
      );
    } else {
      ctx.fillStyle = drawing.color || theme.textColor;
      const fontSize = drawing.fontSize || 14;
      ctx.font = `${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      const lines = (drawing.text || 'Text').split('\n');
      const lineHeight = fontSize * 1.4;
      lines.forEach((line, i) => {
        ctx.fillText(line, x2, y2 + i * lineHeight);
      });
    }
  }

  private static drawLongShort(
    ctx: CanvasRenderingContext2D,
    drawing: Drawing,
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    theme: ChartTheme,
    isActive: boolean = false
  ) {
    const isLong = drawing.type === 'long';
    const pEntry = drawing.points[0];
    const pEnd = drawing.points[1];
    const pTP = drawing.points[2];
    const pSL = drawing.points[3];
    if (!pEntry || !pEnd || !pTP || !pSL) return;

    const x1 = this.getXFromPoint(pEntry, scale, candles, timeframe);
    const x2 = this.getXFromPoint(pEnd, scale, candles, timeframe);
    if (x1 === undefined || x2 === undefined) return;

    const y1 = scale.getY(pEntry.price!);
    const yTP = scale.getY(pTP.price!);
    const ySL = scale.getY(pSL.price!);
    const leftX = Math.min(x1, x2);
    const boxW = Math.abs(x2 - x1);
    const alpha = drawing.opacity ?? 0.2;

    // Target area (TP)
    ctx.fillStyle = hexToRgba(theme.bullColor, isActive ? Math.min(0.45, alpha + 0.08) : alpha);
    ctx.fillRect(leftX, Math.min(y1, yTP), boxW, Math.abs(y1 - yTP));

    // Stop area (SL)
    ctx.fillStyle = hexToRgba(theme.bearColor, isActive ? Math.min(0.45, alpha + 0.08) : alpha);
    ctx.fillRect(leftX, Math.min(y1, ySL), boxW, Math.abs(y1 - ySL));

    // Entry line
    ctx.strokeStyle = theme.textColor;
    ctx.globalAlpha = isActive ? 0.8 : 0.35;
    ctx.lineWidth = isActive ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(leftX, Math.round(y1) + 0.5);
    ctx.lineTo(leftX + boxW, Math.round(y1) + 0.5);
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    // RR Ratio Label: ONLY shown when hovered, clicked/selected, or being adjusted
    if (isActive) {
      const risk = Math.abs(pEntry.price! - pSL.price!);
      const reward = Math.abs(pTP.price! - pEntry.price!);
      const ratio = risk === 0 ? '0.00' : (reward / risk).toFixed(2);
      const labelX = leftX + boxW * 0.5;
      const labelY = y1 + (isLong ? -24 : 24);
      this.drawBubbleLabel(
        ctx,
        `R:R ${ratio}`,
        labelX,
        labelY,
        labelX,
        y1,
        10,
        '#1e222d',
        '#ffffff'
      );
    }
  }

  private static drawHandles(
    ctx: CanvasRenderingContext2D,
    drawing: Drawing,
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    theme: ChartTheme
  ) {
    ctx.fillStyle = theme.backgroundColor;
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 1.5;

    if (drawing.type === 'rectangle') {
      const p1 = drawing.points[0];
      const p2 = drawing.points[1];
      if (!p1 || !p2) return;

      const x1 = this.getXFromPoint(p1, scale, candles, timeframe);
      const x2 = this.getXFromPoint(p2, scale, candles, timeframe);
      if (x1 === undefined || x2 === undefined) return;
      const y1 = scale.getY(p1.price!);
      const y2 = scale.getY(p2.price!);

      [
        { x: x1, y: y1 },
        { x: x2, y: y1 },
        { x: x1, y: y2 },
        { x: x2, y: y2 },
      ].forEach((h) => {
        ctx.beginPath();
        ctx.arc(h.x, h.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      return;
    }

    if (drawing.type === 'text' || drawing.type === 'callout') {
      const box = HitTestEngine.getBoxDimensions(drawing, scale, candles, timeframe, ctx);
      if (!box) return;

      const handles = [
        { x: box.x, y: box.y },
        { x: box.x + box.w, y: box.y },
        { x: box.x, y: box.y + box.h },
        { x: box.x + box.w, y: box.y + box.h },
      ];

      if (drawing.type === 'callout') {
        const p1 = drawing.points[0];
        const x1 = this.getXFromPoint(p1, scale, candles, timeframe);
        if (x1 !== undefined) {
          handles.push({ x: x1, y: scale.getY(p1.price!) });
        }
      }

      handles.forEach((h) => {
        ctx.beginPath();
        ctx.arc(h.x, h.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      return;
    }

    if (drawing.type === 'long' || drawing.type === 'short') {
      const pEntry = drawing.points[0];
      const pEnd = drawing.points[1];
      const pTP = drawing.points[2];
      const pSL = drawing.points[3];
      if (!pEntry || !pEnd || !pTP || !pSL) return;

      const x1 = this.getXFromPoint(pEntry, scale, candles, timeframe);
      const x2 = this.getXFromPoint(pEnd, scale, candles, timeframe);
      if (x1 === undefined || x2 === undefined) return;

      const handles = [
        { x: x1, y: scale.getY(pTP.price!) },
        { x: x1, y: scale.getY(pEntry.price!) },
        { x: x1, y: scale.getY(pSL.price!) },
        { x: x2, y: scale.getY(pEntry.price!) },
      ];

      handles.forEach((h) => {
        ctx.beginPath();
        ctx.arc(h.x, h.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      return;
    }

    if (drawing.type === 'hline') {
      const p = drawing.points[0];
      if (!p || p.price === undefined) return;
      const y = scale.getY(p.price);
      ctx.beginPath();
      ctx.arc(scale.chartWidth / 2, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    drawing.points.forEach((p) => {
      const x = this.getXFromPoint(p, scale, candles, timeframe);
      if (x === undefined || p.price === undefined) return;
      const y = scale.getY(p.price);
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }
}
