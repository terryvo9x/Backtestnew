import { useState, useCallback, useMemo } from 'react';

export interface ViewState {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
  autoScale: boolean;
  autoScroll: boolean;
  rightIndex: number;
}

export class ViewportManager {
  public static getStartIndex(offsetX: number, scaleX: number): number {
    // screenX = index * scaleX - offsetX
    // 0 = index * scaleX - offsetX => index = offsetX / scaleX
    return Math.max(0, Math.floor(offsetX / scaleX));
  }

  public static getEndIndex(width: number, offsetX: number, scaleX: number, totalCandles: number): number {
    const chartWidth = width - 50;
    // chartWidth = index * scaleX - offsetX => index = (chartWidth + offsetX) / scaleX
    return Math.min(totalCandles - 1, Math.ceil((chartWidth + offsetX) / scaleX) + 5);
  }
}
