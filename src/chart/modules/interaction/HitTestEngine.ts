import { Drawing } from '../../../system/store/chartStore';
import { ScaleManager } from './state/ScaleManager';
import { Candle } from '../../../data/timeframeUtils';
import { TimeScaleConverter } from './state/TimeScaleConverter';

export interface HitResult {
  drawingId: string;
  type: 'body' | 'point' | 'handle';
  pointIndex?: number;
  handleType?: string;
}

export class HitTestEngine {
  public static distToSegment(
    p: { x: number; y: number },
    v: { x: number; y: number },
    w: { x: number; y: number }
  ) {
    const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
    if (l2 === 0) return Math.sqrt((p.x - v.x) ** 2 + (p.y - v.y) ** 2);
    let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.sqrt((p.x - (v.x + t * (w.x - v.x))) ** 2 + (p.y - (v.y + t * (w.y - v.y))) ** 2);
  }

  public static getXFromPoint(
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

  public static test(
    x: number,
    y: number,
    drawings: Drawing[],
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    ctx: CanvasRenderingContext2D,
    selectedId: string | null
  ): HitResult | null {
    // 1. Test handles of selected drawing first
    if (selectedId) {
      const selected = drawings.find((d) => d.id === selectedId);
      if (selected) {
        const handle = this.testHandles(x, y, selected, scale, candles, timeframe, ctx);
        if (handle) return handle;
      }
    }

    // 2. Test points from top-most drawing downward
    for (let dIdx = drawings.length - 1; dIdx >= 0; dIdx--) {
      const drawing = drawings[dIdx];
      if (drawing.type === 'hline') continue;
      for (let i = 0; i < drawing.points.length; i++) {
        const p = drawing.points[i];
        const px = this.getXFromPoint(p, scale, candles, timeframe);
        if (px === undefined || p.price === undefined) continue;
        const py = scale.getY(p.price);
        if (Math.abs(x - px) < 10 && Math.abs(y - py) < 10) {
          return { drawingId: drawing.id, type: 'point', pointIndex: i };
        }
      }
    }

    // 3. Test bodies from top-most drawing downward
    for (let dIdx = drawings.length - 1; dIdx >= 0; dIdx--) {
      const drawing = drawings[dIdx];
      if (this.testBody(x, y, drawing, scale, candles, timeframe, ctx)) {
        return { drawingId: drawing.id, type: 'body' };
      }
    }

    return null;
  }

  private static testHandles(
    x: number,
    y: number,
    drawing: Drawing,
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    ctx: CanvasRenderingContext2D
  ): HitResult | null {
    if (drawing.type === 'rectangle') {
      const p1 = drawing.points[0];
      const p2 = drawing.points[1];
      if (!p1 || !p2) return null;

      const x1 = this.getXFromPoint(p1, scale, candles, timeframe);
      const x2 = this.getXFromPoint(p2, scale, candles, timeframe);
      if (x1 === undefined || x2 === undefined) return null;
      const y1 = scale.getY(p1.price!);
      const y2 = scale.getY(p2.price!);

      const handles = [
        { x: x1, y: y1, type: 'tl' },
        { x: x2, y: y1, type: 'tr' },
        { x: x1, y: y2, type: 'bl' },
        { x: x2, y: y2, type: 'br' },
      ];

      for (const h of handles) {
        if (Math.abs(x - h.x) < 12 && Math.abs(y - h.y) < 12) {
          return { drawingId: drawing.id, type: 'handle', handleType: h.type };
        }
      }
    }

    if (drawing.type === 'text' || drawing.type === 'callout') {
      const box = this.getBoxDimensions(drawing, scale, candles, timeframe, ctx);
      if (!box) return null;

      if (drawing.type === 'callout') {
        const p1 = drawing.points[0];
        const x1 = this.getXFromPoint(p1, scale, candles, timeframe);
        if (x1 !== undefined) {
          const y1 = scale.getY(p1.price!);
          if (Math.abs(x - x1) < 12 && Math.abs(y - y1) < 12) {
            return { drawingId: drawing.id, type: 'handle', handleType: 'target' };
          }
        }
      }

      const handles = [
        { x: box.x, y: box.y, type: 'tl' },
        { x: box.x + box.w, y: box.y, type: 'tr' },
        { x: box.x, y: box.y + box.h, type: 'bl' },
        { x: box.x + box.w, y: box.y + box.h, type: 'br' },
      ];

      for (const h of handles) {
        if (Math.abs(x - h.x) < 12 && Math.abs(y - h.y) < 12) {
          return { drawingId: drawing.id, type: 'handle', handleType: h.type };
        }
      }
    }

    if (drawing.type === 'long' || drawing.type === 'short') {
      const pEntry = drawing.points[0];
      const pEnd = drawing.points[1];
      const pTP = drawing.points[2];
      const pSL = drawing.points[3];
      if (!pEntry || !pEnd || !pTP || !pSL) return null;

      const x1 = this.getXFromPoint(pEntry, scale, candles, timeframe);
      const x2 = this.getXFromPoint(pEnd, scale, candles, timeframe);
      if (x1 === undefined || x2 === undefined) return null;

      const handles = [
        { x: x1, y: scale.getY(pTP.price!), type: 'tp' },
        { x: x1, y: scale.getY(pEntry.price!), type: 'entry' },
        { x: x1, y: scale.getY(pSL.price!), type: 'sl' },
        { x: x2, y: scale.getY(pEntry.price!), type: 'end' },
      ];

      for (const h of handles) {
        if (Math.abs(x - h.x) < 12 && Math.abs(y - h.y) < 12) {
          return { drawingId: drawing.id, type: 'handle', handleType: h.type };
        }
      }
    }

    return null;
  }

  private static testBody(
    x: number,
    y: number,
    drawing: Drawing,
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    ctx: CanvasRenderingContext2D
  ): boolean {
    const p1 = drawing.points[0];
    const p2 = drawing.points[1];
    if (!p1 || p1.price === undefined) return false;

    const y1 = scale.getY(p1.price);
    const padding = 6;

    if (drawing.type === 'hline') {
      return Math.abs(y - y1) < 5 + padding;
    }

    const x1 = this.getXFromPoint(p1, scale, candles, timeframe);
    if (x1 === undefined) return false;

    let x2 = x1;
    let y2 = y1;
    if (p2 && p2.price !== undefined) {
      const px2 = this.getXFromPoint(p2, scale, candles, timeframe);
      if (px2 === undefined) return false;
      x2 = px2;
      y2 = scale.getY(p2.price);
    }

    if (drawing.type === 'trendline') {
      return this.distToSegment({ x, y }, { x: x1, y: y1 }, { x: x2, y: y2 }) < 5 + padding;
    }

    if (drawing.type === 'rectangle' || drawing.type === 'fibonacci') {
      const minX = Math.min(x1, x2) - padding;
      const maxX = Math.max(x1, x2) + padding;
      const minY = Math.min(y1, y2) - padding;
      const maxY = Math.max(y1, y2) + padding;
      return x >= minX && x <= maxX && y >= minY && y <= maxY;
    }

    if (drawing.type === 'text' || drawing.type === 'callout') {
      const box = this.getBoxDimensions(drawing, scale, candles, timeframe, ctx);
      if (!box) return false;

      if (
        x >= box.x - padding &&
        x <= box.x + box.w + padding &&
        y >= box.y - padding &&
        y <= box.y + box.h + padding
      ) {
        return true;
      }

      if (drawing.type === 'callout') {
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        return this.distToSegment({ x, y }, { x: cx, y: cy }, { x: x1, y: y1 }) < 5 + padding;
      }
    }

    if (drawing.type === 'long' || drawing.type === 'short') {
      const pTP = drawing.points[2];
      const pSL = drawing.points[3];
      if (!pTP || !pSL) return false;
      const yTP = scale.getY(pTP.price!);
      const ySL = scale.getY(pSL.price!);
      const minX = Math.min(x1, x2) - padding;
      const maxX = Math.max(x1, x2) + padding;
      const minY = Math.min(y1, yTP, ySL) - padding;
      const maxY = Math.max(y1, yTP, ySL) + padding;
      return x >= minX && x <= maxX && y >= minY && y <= maxY;
    }

    return false;
  }

  public static getBoxDimensions(
    drawing: Drawing,
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    ctx: CanvasRenderingContext2D
  ) {
    const p2 = drawing.points[1] || drawing.points[0];
    if (!p2 || p2.price === undefined) return null;

    const x2 = this.getXFromPoint(p2, scale, candles, timeframe);
    if (x2 === undefined) return null;
    const y2 = scale.getY(p2.price);

    const fontSize = drawing.fontSize || (drawing.type === 'callout' ? 12 : 14);
    const text = drawing.text || (drawing.type === 'callout' ? 'Callout' : 'Text');
    ctx.font = `${drawing.type === 'callout' ? '600 ' : ''}${fontSize}px sans-serif`;
    const lines = text.split('\n');
    const lineHeight = fontSize * 1.35;

    let maxLineWidth = 0;
    lines.forEach((line) => {
      const width = ctx.measureText(line).width;
      if (width > maxLineWidth) maxLineWidth = width;
    });

    const padding = drawing.settings?.padding || 8;
    const w = maxLineWidth + padding * 2;
    const h = lines.length * lineHeight + padding * 1.5;

    if (drawing.type === 'callout') {
      return { x: x2 - w / 2, y: y2 - h / 2, w, h };
    }
    return { x: x2, y: y2, w, h };
  }
}
