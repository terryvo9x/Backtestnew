import { Drawing, DrawingPoint } from '../../../system/store/chartStore';
import { ScaleManager } from './state/ScaleManager';
import { Candle } from '../../../data/timeframeUtils';
import { TimeScaleConverter } from './state/TimeScaleConverter';

function resolvePointX(
  p: DrawingPoint,
  scale: ScaleManager,
  candles: Candle[],
  timeframe: string
): number {
  if (p.time !== undefined) {
    const fIdx = TimeScaleConverter.getFractionalIndex(p.time, candles, timeframe);
    if (fIdx !== undefined) return scale.getX(fIdx);
  }
  if (p.index !== undefined) return scale.getX(p.index);
  return p.x ?? 0;
}

export class DragManager {
  public static handleDrag(
    drawing: Drawing,
    dx: number,
    dy: number,
    startPoints: DrawingPoint[],
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    moveWhole: boolean = true
  ): Partial<Drawing> {
    if (drawing.type === 'hline') {
      const startP = startPoints[0];
      const newY = Math.max(0, Math.min(scale.chartHeight, startP.y + dy));
      const newPrice = scale.getPrice(newY);
      return {
        points: [{ ...drawing.points[0], y: newY, price: newPrice }],
      };
    }

    if (drawing.type === 'callout' && !moveWhole) {
      const startP = startPoints[1] || startPoints[0];
      const newX = Math.max(0, Math.min(scale.chartWidth, startP.x + dx));
      const newY = Math.max(0, Math.min(scale.chartHeight, startP.y + dy));
      const newPrice = scale.getPrice(newY);
      const newFIdx = scale.getFractionalIndex(newX);
      const newTime = TimeScaleConverter.getTimeFromIndex(newFIdx, candles, timeframe);
      return {
        points: [
          drawing.points[0],
          { x: newX, y: newY, time: newTime, price: newPrice, index: Math.floor(newFIdx) },
        ],
      };
    }

    const newPoints = drawing.points.map((_, i) => {
      const startP = startPoints[i];
      const newX = startP.x + dx;
      const newY = startP.y + dy;
      const newPrice = scale.getPrice(newY);
      const newFIdx = scale.getFractionalIndex(newX);
      const newTime = TimeScaleConverter.getTimeFromIndex(newFIdx, candles, timeframe);
      return {
        x: newX,
        y: newY,
        time: newTime,
        price: newPrice,
        index: Math.floor(newFIdx),
      };
    });

    return { points: newPoints };
  }

  public static handlePointDrag(
    drawing: Drawing,
    pointIndex: number,
    x: number,
    y: number,
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string
  ): Partial<Drawing> {
    const boundedX = Math.max(0, Math.min(scale.chartWidth, x));
    const boundedY = Math.max(0, Math.min(scale.chartHeight, y));
    const price = scale.getPrice(boundedY);
    const fIdx = scale.getFractionalIndex(boundedX);
    const time = TimeScaleConverter.getTimeFromIndex(fIdx, candles, timeframe);

    const newPoints = [...drawing.points];

    if (drawing.type === 'hline') {
      newPoints[0] = { ...newPoints[0], y: boundedY, price };
      return { points: newPoints };
    }

    if ((drawing.type === 'long' || drawing.type === 'short') && pointIndex === 0) {
      const oldEntryX = resolvePointX(drawing.points[0], scale, candles, timeframe);
      const oldEntryY = scale.getY(drawing.points[0].price!);
      const dx = boundedX - oldEntryX;
      const dy = boundedY - oldEntryY;

      for (let i = 0; i < newPoints.length; i++) {
        const p = drawing.points[i];
        const nextX = resolvePointX(p, scale, candles, timeframe) + dx;
        const nextY = scale.getY(p.price!) + dy;
        const nextFIdx = scale.getFractionalIndex(nextX);
        newPoints[i] = {
          ...p,
          x: nextX,
          y: nextY,
          price: scale.getPrice(nextY),
          time: TimeScaleConverter.getTimeFromIndex(nextFIdx, candles, timeframe),
          index: Math.floor(nextFIdx),
        };
      }
      return { points: newPoints };
    }

    newPoints[pointIndex] = {
      x: boundedX,
      y: boundedY,
      time,
      price,
      index: Math.floor(fIdx),
    };

    return { points: newPoints };
  }

  public static handleResize(
    drawing: Drawing,
    handleType: string,
    x: number,
    y: number,
    scale: ScaleManager,
    candles: Candle[],
    timeframe: string,
    _ctx: CanvasRenderingContext2D
  ): Partial<Drawing> {
    const boundedX = Math.max(0, Math.min(scale.chartWidth, x));
    const boundedY = Math.max(0, Math.min(scale.chartHeight, y));
    const price = scale.getPrice(boundedY);
    const fIdx = scale.getFractionalIndex(boundedX);
    const time = TimeScaleConverter.getTimeFromIndex(fIdx, candles, timeframe);
    const idx = Math.floor(fIdx);

    if (drawing.type === 'text' || drawing.type === 'callout') {
      const newPoints = [...drawing.points];
      if (handleType === 'target' && drawing.type === 'callout') {
        newPoints[0] = { x: boundedX, y: boundedY, time, price, index: idx };
      } else {
        newPoints[1] = { x: boundedX, y: boundedY, time, price, index: idx };
      }
      return { points: newPoints };
    }

    if (drawing.type === 'rectangle') {
      const newPoints = [...drawing.points];
      if (handleType === 'tl') {
        newPoints[0] = { ...newPoints[0], x: boundedX, y: boundedY, price, index: idx, time };
      } else if (handleType === 'br') {
        newPoints[1] = { ...newPoints[1], x: boundedX, y: boundedY, price, index: idx, time };
      } else if (handleType === 'tr') {
        newPoints[0] = { ...newPoints[0], y: boundedY, price };
        newPoints[1] = { ...newPoints[1], x: boundedX, index: idx, time };
      } else if (handleType === 'bl') {
        newPoints[0] = { ...newPoints[0], x: boundedX, index: idx, time };
        newPoints[1] = { ...newPoints[1], y: boundedY, price };
      }
      return { points: newPoints };
    }

    if (drawing.type === 'long' || drawing.type === 'short') {
      const newPoints = [...drawing.points];

      if (handleType === 'tp') {
        newPoints[2] = { ...newPoints[2], price, y: boundedY };
      } else if (handleType === 'sl') {
        newPoints[3] = { ...newPoints[3], price, y: boundedY };
      } else if (handleType === 'end') {
        newPoints[1] = { ...newPoints[1], x: boundedX, index: idx, time };
      } else if (handleType === 'entry') {
        // Fixed NaN bug: resolve point X from timestamp instead of possibly-undefined index
        const oldEntryX = resolvePointX(drawing.points[0], scale, candles, timeframe);
        const oldEntryY = scale.getY(drawing.points[0].price!);
        const dx = boundedX - oldEntryX;
        const dy = boundedY - oldEntryY;

        for (let i = 0; i < newPoints.length; i++) {
          const p = drawing.points[i];
          const nextX = resolvePointX(p, scale, candles, timeframe) + dx;
          const nextY = scale.getY(p.price!) + dy;
          const nextFIdx = scale.getFractionalIndex(nextX);
          newPoints[i] = {
            ...p,
            x: nextX,
            y: nextY,
            price: scale.getPrice(nextY),
            time: TimeScaleConverter.getTimeFromIndex(nextFIdx, candles, timeframe),
            index: Math.floor(nextFIdx),
          };
        }
      }
      return { points: newPoints };
    }

    return {};
  }
}
