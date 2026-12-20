import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useReplayStore } from '../system/store/replayStore';
import { useChartStore, Drawing, DrawingPoint, getDefaultTheme } from '../system/store/chartStore';
import { useTradeStore, OrderType } from '../system/store/tradeStore';
import { useThemeStore } from '../system/store/themeStore';
import { useDatasetStore } from '../system/store/datasetStore';
import { dataManager } from '../data/DataManager';
import {
  formatPrice,
  getPricePrecision,
  getFormingCandleInfo,
  getTimeframeMinutes,
} from '../data/timeframeUtils';
import { DrawingSettings } from '../system/layout/DrawingSettings';
import { Upload } from 'lucide-react';

import { ScaleManager } from './modules/interaction/state/ScaleManager';
import { GridRenderer, PRICE_AXIS_WIDTH, TIME_AXIS_HEIGHT } from './modules/rendering/GridRenderer';
import { CandleRenderer } from './modules/rendering/CandleRenderer';
import { DrawingRenderer } from './modules/rendering/DrawingRenderer';
import { HitTestEngine } from './modules/interaction/HitTestEngine';
import { DragManager } from './modules/interaction/DragManager';
import { TimeScaleConverter } from './modules/interaction/state/TimeScaleConverter';
import { TradeRenderer } from './modules/rendering/TradeRenderer';
import { ViewportManager } from './modules/interaction/state/ViewportManager';
import { IndicatorRenderer } from './modules/rendering/IndicatorRenderer';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatCrosshairTime(timestamp: number): string {
  const d = new Date(timestamp);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mon = MONTH_SHORT[d.getUTCMonth()];
  const yy = String(d.getUTCFullYear()).slice(-2);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${dd} ${mon} '${yy} ${hh}:${mm}`;
}

export const Chart: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const candleCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawingCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const crosshairCanvasRef = useRef<HTMLCanvasElement>(null);

  const { candles: baseCandles, baseMinutes, currentIndex, prevIndex, tradeAmount, resetCounter } =
    useReplayStore();
  const {
    showEMA,
    activeTool,
    setActiveTool,
    drawings,
    addDrawing,
    updateDrawing,
    deleteDrawing,
    selectedDrawingId,
    setSelectedDrawingId,
    timeframe,
    customColors,
    showToast,
  } = useChartStore();
  const { isDarkMode } = useThemeStore();
  const { datasets, activeDatasetId, setIsDatasetModalOpen } = useDatasetStore();
  const { updatePnLBatch, positions, openPosition, updatePosition, closePosition } = useTradeStore();

  const activeSymbol = useMemo(() => {
    const ds = datasets.find((d) => d.id === activeDatasetId);
    return ds?.symbol || '';
  }, [datasets, activeDatasetId]);

  // Honor user custom color settings merged cleanly with light/dark defaults
  const theme = useMemo(
    () => ({ ...getDefaultTheme(isDarkMode), ...customColors }),
    [isDarkMode, customColors]
  );

  // Sync base candles & timeframe resolution into DataManager cache
  const visibleCandles = useMemo(() => {
    dataManager.setBaseData(baseCandles, baseMinutes);
    return dataManager.getVisibleCandles(timeframe, currentIndex);
  }, [baseCandles, baseMinutes, timeframe, currentIndex]);

  const adjustedIndex = Math.max(0, visibleCandles.length - 1);
  const currentCandle = baseCandles[currentIndex];
  const formingInfo = useMemo(
    () => getFormingCandleInfo(baseCandles, currentIndex, timeframe, baseMinutes),
    [baseCandles, currentIndex, timeframe, baseMinutes]
  );
  const isSubBaseTimeframe = getTimeframeMinutes(timeframe) < Math.max(1, baseMinutes);

  // Consistent decimal precision derived from active instrument price
  const pricePrecision = useMemo(() => {
    const refPrice = currentCandle?.close || visibleCandles[visibleCandles.length - 1]?.close || 100;
    return getPricePrecision(refPrice);
  }, [currentCandle?.close, visibleCandles]);

  // Only compute EMA when explicitly enabled (blank chart by default = zero wasted CPU)
  const emaData = useMemo(() => {
    if (!showEMA || visibleCandles.length === 0) return [];
    const period = 20;
    const k = 2 / (period + 1);
    const result = new Array<number>(visibleCandles.length);
    let ema = visibleCandles[0].close;
    for (let i = 0; i < visibleCandles.length; i++) {
      ema = visibleCandles[i].close * k + ema * (1 - k);
      result[i] = ema;
    }
    return result;
  }, [showEMA, visibleCandles]);

  // Evaluate EVERY intermediate base candle whenever replay advances (never misses SL/TP or LIMIT fills)
  useEffect(() => {
    if (baseCandles.length === 0) return;
    if (currentIndex > prevIndex) {
      const start = Math.max(0, prevIndex + 1);
      const end = Math.min(baseCandles.length - 1, currentIndex);
      if (start <= end) {
        updatePnLBatch(baseCandles.slice(start, end + 1));
      }
    } else if (baseCandles[currentIndex]) {
      updatePnLBatch([baseCandles[currentIndex]]);
    }
  }, [baseCandles, currentIndex, prevIndex, updatePnLBatch]);

  // Viewport & dimensions
  const [dimensions, setDimensions] = useState({ width: 0, height: 0, dpr: 1 });
  const [viewState, setViewState] = useState({
    autoScale: true,
    autoScroll: true,
    rightIndex: 0,
  });

  const viewStateRef = useRef({
    scaleX: 10,
    scaleY: 1,
    offsetX: 0,
    offsetY: 0,
  });

  // Track previous timeframe & candles for smooth viewport anchoring across TF switches
  const prevTimeframeRef = useRef(timeframe);
  const prevCandlesRef = useRef(visibleCandles);
  const lastResetRef = useRef(resetCounter);

  // Interactive states
  const [isDragging, setIsDragging] = useState(false);
  const [isScalingY, setIsScalingY] = useState(false);
  const [isScalingX, setIsScalingX] = useState(false);
  const [draggingHandle, setDraggingHandle] = useState<{ drawingId: string; handleType: string } | null>(null);
  const [draggingPoint, setDraggingPoint] = useState<{ drawingId: string; pointIndex: number } | null>(null);
  const [draggingPosition, setDraggingPosition] = useState<{ id: string; type: 'entry' | 'sl' | 'tp' } | null>(null);
  const [draggingDrawing, setDraggingDrawing] = useState<{
    drawingId: string;
    startPoints: DrawingPoint[];
    moveWhole?: boolean;
  } | null>(null);
  const [currentDrawing, setCurrentDrawing] = useState<Drawing | null>(null);
  const [hoveredDrawingId, setHoveredDrawingId] = useState<string | null>(null);
  const hoveredDrawingIdRef = useRef<string | null>(null);
  const [legendIndex, setLegendIndex] = useState<number | null>(null);
  const lastLegendIdxRef = useRef<number>(-1);

  const [showTradeConfirm, setShowTradeConfirm] = useState(false);
  const [tradeParams, setTradeParams] = useState<{
    type: OrderType;
    entry: number;
    sl: number;
    tp: number;
  } | null>(null);
  const [textInput, setTextInput] = useState<{
    x: number;
    y: number;
    time: number;
    price: number;
    drawingId?: string;
  } | null>(null);
  const [textInputValue, setTextInputValue] = useState('');
  const [measurement, setMeasurement] = useState<{
    start: { x: number; y: number; time: number; price: number; index: number };
    end: { x: number; y: number; time: number; price: number; index: number };
  } | null>(null);

  const mousePosRef = useRef({ x: -1, y: -1 });
  const lastMousePosRef = useRef({ x: 0, y: 0 });
  const pinchStateRef = useRef<{ dist: number; midX: number } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const isTouchActiveRef = useRef(false);
  const interactionRef = useRef<{
    start: (x: number, y: number, isTouch: boolean) => void;
    move: (x: number, y: number, shiftKey: boolean, isTouch: boolean) => void;
    end: () => void;
    doubleTap: (x: number, y: number) => void;
  }>({
    start: () => {},
    move: () => {},
    end: () => {},
    doubleTap: () => {},
  });

  const scaleManagerRef = useRef<ScaleManager>(
    new ScaleManager({
      width: 0,
      height: 0,
      paddingTop: 28,
      paddingBottom: 42,
      priceRange: { min: 0, max: 100 },
      candleWidth: 10,
      offsetX: 0,
      offsetY: 0,
      rightIndex: 0,
      chartWidth: 0,
      chartHeight: 0,
      precision: 2,
    })
  );
  const scaleManager = scaleManagerRef.current;

  // Demand-driven render scheduler (ZERO idle CPU usage!)
  const dirtyFlags = useRef({
    bg: true,
    candles: true,
    drawing: true,
    overlay: true,
    crosshair: true,
  });
  const rafIdRef = useRef<number | null>(null);
  const renderRef = useRef<() => void>(() => {});

  const scheduleRender = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      renderRef.current();
    });
  }, []);

  const markDirty = useCallback(
    (layer: 'bg' | 'candles' | 'drawing' | 'overlay' | 'crosshair' | 'all' = 'all') => {
      if (layer === 'all') {
        dirtyFlags.current.bg = true;
        dirtyFlags.current.candles = true;
        dirtyFlags.current.drawing = true;
        dirtyFlags.current.overlay = true;
        dirtyFlags.current.crosshair = true;
      } else {
        dirtyFlags.current[layer] = true;
      }
      scheduleRender();
    },
    [scheduleRender]
  );

  // Cleanup any pending rAF on unmount (reset ref to null for React 19 StrictMode remounts)
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  // Size canvases crisply with devicePixelRatio
  const resizeCanvases = useCallback((width: number, height: number, dpr: number) => {
    const refs = [
      bgCanvasRef.current,
      candleCanvasRef.current,
      drawingCanvasRef.current,
      overlayCanvasRef.current,
      crosshairCanvasRef.current,
    ];
    for (const canvas of refs) {
      if (!canvas) continue;
      const targetW = Math.max(1, Math.floor(width * dpr));
      const targetH = Math.max(1, Math.floor(height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }, []);

  useEffect(() => {
    if (dimensions.width > 0 && dimensions.height > 0) {
      resizeCanvases(dimensions.width, dimensions.height, dimensions.dpr);
      markDirty('all');
    }
  }, [dimensions, resizeCanvases, markDirty]);

  const updateScaleManager = useCallback(() => {
    const chartWidth = Math.max(1, dimensions.width - PRICE_AXIS_WIDTH);
    const chartHeight = Math.max(1, dimensions.height - TIME_AXIS_HEIGHT);
    if (dimensions.width <= 0 || dimensions.height <= 0) return;

    let min = Infinity;
    let max = -Infinity;

    const { scaleX, scaleY, offsetX, offsetY } = viewStateRef.current;
    const calcStartIndex = Math.max(0, Math.floor(offsetX / scaleX));
    const calcEndIndex = Math.min(
      visibleCandles.length - 1,
      Math.ceil((chartWidth + offsetX) / scaleX)
    );

    for (let i = calcStartIndex; i <= calcEndIndex; i++) {
      const c = visibleCandles[i];
      if (c && !isNaN(c.low) && !isNaN(c.high)) {
        if (c.low < min) min = c.low;
        if (c.high > max) max = c.high;
      }
    }

    if (min === Infinity || isNaN(min) || isNaN(max)) {
      min = 0;
      max = 100;
    }

    const center = (max + min) / 2;
    const rawRange = Math.max(Math.pow(10, -pricePrecision), max - min);
    const scaledRange = rawRange / Math.max(0.01, scaleY);
    const padding = scaledRange * 0.14;

    scaleManagerRef.current.updateConfig({
      width: dimensions.width,
      height: dimensions.height,
      priceRange: {
        min: center - scaledRange / 2 - padding,
        max: center + scaledRange / 2 + padding,
      },
      candleWidth: scaleX,
      offsetX,
      offsetY: viewState.autoScale ? 0 : offsetY,
      rightIndex: viewState.rightIndex,
      chartWidth,
      chartHeight,
      precision: pricePrecision,
    });
  }, [dimensions, visibleCandles, viewState.autoScale, viewState.rightIndex, pricePrecision]);

  const performReset = useCallback(() => {
    const chartWidth = Math.max(100, dimensions.width - PRICE_AXIS_WIDTH);
    const defaultScaleX = 10;
    viewStateRef.current.scaleX = defaultScaleX;
    viewStateRef.current.scaleY = 1;
    viewStateRef.current.offsetY = 0;
    const targetIndex = Math.max(0, visibleCandles.length - 1);
    viewStateRef.current.offsetX = Math.max(0, targetIndex * defaultScaleX - chartWidth + 130);
    setViewState({
      autoScale: true,
      autoScroll: true,
      rightIndex: targetIndex,
    });
    markDirty('all');
  }, [dimensions.width, visibleCandles.length, markDirty]);

  // Reset chart view when resetCounter increments (no setTimeout race conditions!)
  useEffect(() => {
    if (lastResetRef.current !== resetCounter && dimensions.width > 0) {
      lastResetRef.current = resetCounter;
      performReset();
    }
  }, [resetCounter, dimensions.width, performReset]);

  // Keep viewport smoothly anchored when switching timeframes
  useEffect(() => {
    const chartWidth = dimensions.width - PRICE_AXIS_WIDTH;
    if (chartWidth <= 0) return;

    if (prevTimeframeRef.current !== timeframe || prevCandlesRef.current !== visibleCandles) {
      const prevTf = prevTimeframeRef.current;
      const prevCandles = prevCandlesRef.current;

      if (prevTf !== timeframe && prevCandles.length > 0 && visibleCandles.length > 0) {
        if (viewState.autoScroll) {
          const targetIndex = visibleCandles.length - 1;
          viewStateRef.current.offsetX = Math.max(
            0,
            targetIndex * viewStateRef.current.scaleX - chartWidth + 130
          );
          setViewState((prev) => ({ ...prev, rightIndex: targetIndex }));
        } else {
          const centerIndex =
            (chartWidth / 2 + viewStateRef.current.offsetX) / viewStateRef.current.scaleX;
          const centerTime = TimeScaleConverter.getTimeFromIndex(centerIndex, prevCandles, prevTf);
          const newCenterIdx = TimeScaleConverter.getFractionalIndex(
            centerTime,
            visibleCandles,
            timeframe
          );
          if (newCenterIdx !== undefined) {
            viewStateRef.current.offsetX = Math.max(
              0,
              newCenterIdx * viewStateRef.current.scaleX - chartWidth / 2
            );
            setViewState((prev) => ({ ...prev, rightIndex: Math.floor(newCenterIdx) }));
          }
        }
      }
      prevTimeframeRef.current = timeframe;
      prevCandlesRef.current = visibleCandles;
      markDirty('all');
    }
  }, [timeframe, visibleCandles, dimensions.width, viewState.autoScroll, markDirty]);

  // Pin right edge in auto-scroll mode during replay
  useEffect(() => {
    if (!viewState.autoScroll || dimensions.width <= 0) return;
    const chartWidth = dimensions.width - PRICE_AXIS_WIDTH;
    const newOffsetX = Math.max(0, adjustedIndex * viewStateRef.current.scaleX - chartWidth + 130);
    if (
      Math.abs(viewStateRef.current.offsetX - newOffsetX) > 0.1 ||
      viewState.rightIndex !== adjustedIndex
    ) {
      viewStateRef.current.offsetX = newOffsetX;
      setViewState((prev) =>
        prev.rightIndex === adjustedIndex ? prev : { ...prev, rightIndex: adjustedIndex }
      );
      markDirty('all');
    }
  }, [adjustedIndex, dimensions.width, viewState.autoScroll, viewState.rightIndex, markDirty]);

  // Mark layers dirty when specific reactive states change
  useEffect(() => {
    markDirty('all');
  }, [viewState, visibleCandles, theme, showEMA, emaData, pricePrecision, markDirty]);

  useEffect(() => {
    markDirty('drawing');
  }, [drawings, currentDrawing, selectedDrawingId, hoveredDrawingId, markDirty]);

  useEffect(() => {
    markDirty('overlay');
  }, [positions, markDirty]);

  useEffect(() => {
    markDirty('crosshair');
  }, [measurement, markDirty]);

  useEffect(() => {
    if (activeTool !== 'measure') {
      setMeasurement(null);
    }
  }, [activeTool]);

  // Clear hovered legend index when timeframe or replay position changes so stale OHLC never appears
  useEffect(() => {
    lastLegendIdxRef.current = -1;
    setLegendIndex(null);
  }, [timeframe, currentIndex, baseCandles]);

  // Composite real PNG screenshot across all 5 layers
  useEffect(() => {
    const handleReset = () => performReset();
    const handleScreenshot = () => {
      if (dimensions.width <= 0 || dimensions.height <= 0) return;
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = Math.floor(dimensions.width * dimensions.dpr);
      exportCanvas.height = Math.floor(dimensions.height * dimensions.dpr);
      const ectx = exportCanvas.getContext('2d');
      if (!ectx) return;

      const layers = [
        bgCanvasRef.current,
        candleCanvasRef.current,
        drawingCanvasRef.current,
        overlayCanvasRef.current,
      ];
      for (const layer of layers) {
        if (layer) ectx.drawImage(layer, 0, 0);
      }

      const dataUrl = exportCanvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${activeSymbol || 'chart'}_${timeframe}_${Date.now()}.png`;
      a.click();
      showToast('Đã tải xuống ảnh chụp biểu đồ PNG.', 'success');
    };

    window.addEventListener('reset-chart-view', handleReset);
    window.addEventListener('trigger-screenshot', handleScreenshot);
    return () => {
      window.removeEventListener('reset-chart-view', handleReset);
      window.removeEventListener('trigger-screenshot', handleScreenshot);
    };
  }, [performReset, dimensions, activeSymbol, timeframe, showToast]);

  // Keyboard shortcuts for chart drawings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setActiveTool('cursor');
        setCurrentDrawing(null);
        setSelectedDrawingId(null);
        setTextInput(null);
        setMeasurement(null);
        setShowTradeConfirm(false);
        markDirty('drawing');
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId) {
        e.preventDefault();
        deleteDrawing(selectedDrawingId);
        markDirty('drawing');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDrawingId, deleteDrawing, setActiveTool, setSelectedDrawingId, markDirty]);

  // Global mouseup so dragging outside the canvas never gets stuck
  useEffect(() => {
    const onWindowMouseUp = () => {
      setIsDragging(false);
      setIsScalingY(false);
      setIsScalingX(false);
      setDraggingPoint(null);
      setDraggingPosition(null);
      setDraggingDrawing(null);
      setDraggingHandle(null);
    };
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => window.removeEventListener('mouseup', onWindowMouseUp);
  }, []);

  // Main Render Function (runs strictly on demand)
  const render = useCallback(() => {
    const { width, height } = dimensions;
    if (width <= 0 || height <= 0) return;

    const chartWidth = Math.max(1, width - PRICE_AXIS_WIDTH);
    const chartHeight = Math.max(1, height - TIME_AXIS_HEIGHT);

    updateScaleManager();

    const { offsetX, scaleX } = viewStateRef.current;
    const startIndex = ViewportManager.getStartIndex(offsetX, scaleX);
    const endIndex = ViewportManager.getEndIndex(chartWidth, offsetX, scaleX, visibleCandles.length);

    // 1. Background & Grid Layer
    if (dirtyFlags.current.bg) {
      const ctx = bgCanvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = theme.backgroundColor;
        ctx.fillRect(0, 0, width, height);
        if (visibleCandles.length > 0) {
          GridRenderer.draw(
            ctx,
            { width, height },
            theme,
            scaleManager,
            visibleCandles,
            viewStateRef.current,
            timeframe
          );
        }
        dirtyFlags.current.bg = false;
      }
    }

    // 2. Candles & Optional EMA Layer
    if (dirtyFlags.current.candles) {
      const ctx = candleCanvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        if (visibleCandles.length > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, chartWidth, chartHeight);
          ctx.clip();

          CandleRenderer.draw(ctx, visibleCandles, startIndex, endIndex, theme, scaleManager, scaleX);

          if (showEMA && emaData.length > 0) {
            IndicatorRenderer.drawEMA(ctx, emaData, startIndex, endIndex, theme, scaleManager);
          }
          ctx.restore();
        }
        dirtyFlags.current.candles = false;
      }
    }

    // 3. Drawings Layer
    if (dirtyFlags.current.drawing) {
      const ctx = drawingCanvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, chartWidth, chartHeight);
        ctx.clip();
        const allDrawings = currentDrawing ? [...drawings, currentDrawing] : drawings;
        DrawingRenderer.draw(
          ctx,
          allDrawings,
          scaleManager,
          visibleCandles,
          timeframe,
          selectedDrawingId,
          theme,
          hoveredDrawingIdRef.current,
          currentDrawing ? currentDrawing.id : null
        );
        ctx.restore();
        dirtyFlags.current.drawing = false;
      }
    }

    // 4. Overlay Layer (Current Price Line + Open/Pending Orders)
    if (dirtyFlags.current.overlay) {
      const ctx = overlayCanvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, width, height);

        if (visibleCandles.length > 0) {
          const lastCandle = visibleCandles[visibleCandles.length - 1];
          const py = scaleManager.getY(lastCandle.close);
          const tagColor =
            lastCandle.close > lastCandle.open
              ? theme.bullColor
              : lastCandle.close < lastCandle.open
                ? theme.bearColor
                : '#787b86';

          if (py >= 0 && py <= chartHeight) {
            const lineY = Math.round(py) + 0.5;
            ctx.save();
            ctx.setLineDash([2, 3]);
            ctx.strokeStyle = tagColor;
            ctx.globalAlpha = 0.6;
            ctx.beginPath();
            ctx.moveTo(0, lineY);
            ctx.lineTo(chartWidth, lineY);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 1.0;

            ctx.fillStyle = tagColor;
            ctx.fillRect(chartWidth, Math.round(py) - 10, PRICE_AXIS_WIDTH, 20);
            ctx.fillStyle = '#ffffff';
            ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(formatPrice(lastCandle.close, pricePrecision), chartWidth + 6, Math.round(py) + 0.5);
            ctx.restore();
          }
        }

        TradeRenderer.draw(ctx, positions, scaleManager, theme, chartWidth, chartHeight);
        dirtyFlags.current.overlay = false;
      }
    }

    // 5. Crosshair & Measure Layer
    if (dirtyFlags.current.crosshair) {
      const ctx = crosshairCanvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        const mPos = mousePosRef.current;

        if (mPos.x >= 0 && mPos.x < chartWidth && mPos.y >= 0 && mPos.y < chartHeight) {
          const cx = Math.round(mPos.x) + 0.5;
          const cy = Math.round(mPos.y) + 0.5;

          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = '#787b86';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx, 0);
          ctx.lineTo(cx, chartHeight);
          ctx.moveTo(0, cy);
          ctx.lineTo(chartWidth, cy);
          ctx.stroke();
          ctx.setLineDash([]);

          // Price axis crosshair badge
          const hoverPrice = scaleManager.getPrice(mPos.y);
          ctx.fillStyle = '#363a45';
          ctx.fillRect(chartWidth, Math.round(mPos.y) - 10, PRICE_AXIS_WIDTH, 20);
          ctx.fillStyle = '#ffffff';
          ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(formatPrice(hoverPrice, pricePrecision), chartWidth + 6, Math.round(mPos.y) + 0.5);

          // Bottom time axis crosshair badge (TradingView style)
          if (visibleCandles.length > 0) {
            const fIdx = scaleManager.getFractionalIndex(mPos.x);
            const hoverTime = TimeScaleConverter.getTimeFromIndex(
              Math.round(fIdx),
              visibleCandles,
              timeframe
            );
            const timeText = formatCrosshairTime(hoverTime);
            ctx.font = '600 10px -apple-system, BlinkMacSystemFont, sans-serif';
            const tw = ctx.measureText(timeText).width + 14;
            const bx = Math.max(2, Math.min(chartWidth - tw - 2, mPos.x - tw / 2));
            ctx.fillStyle = '#363a45';
            ctx.fillRect(bx, chartHeight + 1, tw, TIME_AXIS_HEIGHT - 2);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(timeText, bx + tw / 2, chartHeight + TIME_AXIS_HEIGHT / 2);
          }
          ctx.restore();
        }

        // Ruler / Measure box
        if (measurement) {
          const { start, end } = measurement;
          const startX = scaleManager.getX(start.index);
          const startY = scaleManager.getY(start.price);
          const endX = scaleManager.getX(end.index);
          const endY = scaleManager.getY(end.price);

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, chartWidth, chartHeight);
          ctx.clip();

          ctx.fillStyle = 'rgba(41, 98, 255, 0.12)';
          ctx.strokeStyle = theme.accentColor;
          ctx.lineWidth = 1;
          ctx.fillRect(
            Math.min(startX, endX),
            Math.min(startY, endY),
            Math.abs(endX - startX),
            Math.abs(endY - startY)
          );
          ctx.strokeRect(
            Math.min(startX, endX),
            Math.min(startY, endY),
            Math.abs(endX - startX),
            Math.abs(endY - startY)
          );

          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(endX, endY);
          ctx.stroke();

          const bars = Math.abs(end.index - start.index);
          const diffTime = Math.abs(end.time - start.time);
          const days = Math.floor(diffTime / (24 * 60 * 60 * 1000));
          const hours = Math.floor((diffTime % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
          const mins = Math.floor((diffTime % (60 * 60 * 1000)) / (60 * 1000));
          const timeStr = `${days > 0 ? `${days}d ` : ''}${hours > 0 || days > 0 ? `${hours}h ` : ''}${mins}m`;
          const priceDiff = end.price - start.price;
          const percentDiff = start.price !== 0 ? (priceDiff / start.price) * 100 : 0;

          const labelX = (startX + endX) / 2;
          const labelY = Math.min(startY, endY) - 18;
          const infoText = `${priceDiff >= 0 ? '+' : ''}${formatPrice(priceDiff, pricePrecision)} (${percentDiff.toFixed(2)}%) · ${bars} nến · ${timeStr}`;

          ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
          const tw = ctx.measureText(infoText).width + 12;
          ctx.fillStyle = theme.accentColor;
          ctx.beginPath();
          ctx.roundRect(labelX - tw / 2, labelY - 10, tw, 20, 3);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(infoText, labelX, labelY);
          ctx.restore();
        }

        dirtyFlags.current.crosshair = false;
      }
    }
  }, [
    dimensions,
    theme,
    visibleCandles,
    showEMA,
    emaData,
    drawings,
    currentDrawing,
    selectedDrawingId,
    positions,
    timeframe,
    pricePrecision,
    measurement,
    updateScaleManager,
    scaleManager,
  ]);

  renderRef.current = render;

  // ResizeObserver (captures HiDPI ratio too)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      setDimensions({ width, height, dpr });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Shared pointer handlers (used by both desktop mouse and mobile touch)
  const startInteraction = (x: number, y: number, isTouch: boolean) => {
    const canvas = crosshairCanvasRef.current;
    if (!canvas) return;
    const chartWidth = dimensions.width - PRICE_AXIS_WIDTH;
    const chartHeight = dimensions.height - TIME_AXIS_HEIGHT;
    const posHitTol = isTouch ? 18 : 8;
    const hitTol = isTouch ? 20 : 10;

    lastMousePosRef.current = { x, y };
    mousePosRef.current = { x, y };

    if (x > chartWidth) {
      setIsScalingY(true);
      return;
    }
    if (y > chartHeight) {
      setIsScalingX(true);
      return;
    }

    setIsDragging(true);

    const price = scaleManager.getPrice(y);
    const fractionalIdx = scaleManager.getFractionalIndex(x);
    const clickTime = TimeScaleConverter.getTimeFromIndex(fractionalIdx, visibleCandles, timeframe);
    const index = Math.round(fractionalIdx);

    // Exact hit-test for active position lines and close (X) button using shared TradeRenderer layout
    const ctx = canvas.getContext('2d');
    if (ctx && positions.length > 0) {
      for (const pos of positions) {
        const entryY = scaleManager.getY(pos.entryPrice);
        const isPending = pos.status === 'PENDING';
        const entryLabel = isPending ? `${pos.type} LMT` : pos.type;
        const layout = TradeRenderer.getLabelLayout(
          ctx,
          entryLabel,
          pos.entryPrice,
          entryY,
          chartWidth,
          pricePrecision,
          isPending ? undefined : pos.pnl,
          true
        );

        if (
          x >= layout.closeX - (isTouch ? 6 : 0) &&
          x <= layout.closeX + layout.closeW + (isTouch ? 6 : 0) &&
          y >= layout.labelY - (isTouch ? 6 : 0) &&
          y <= layout.labelY + layout.labelH + (isTouch ? 6 : 0)
        ) {
          if (currentCandle) {
            closePosition(pos.id, currentCandle.close, currentCandle.time);
            markDirty('overlay');
          }
          setIsDragging(false);
          return;
        }

        if (Math.abs(y - entryY) < posHitTol) {
          setDraggingPosition({ id: pos.id, type: 'entry' });
          return;
        }
        if (pos.sl !== undefined && Math.abs(y - scaleManager.getY(pos.sl)) < posHitTol) {
          setDraggingPosition({ id: pos.id, type: 'sl' });
          return;
        }
        if (pos.tp !== undefined && Math.abs(y - scaleManager.getY(pos.tp)) < posHitTol) {
          setDraggingPosition({ id: pos.id, type: 'tp' });
          return;
        }
      }
    }

    if (activeTool === 'measure') {
      setMeasurement({
        start: { x, y, time: clickTime, price, index },
        end: { x, y, time: clickTime, price, index },
      });
      return;
    }

    if (activeTool === 'cursor') {
      if (!ctx) return;
      const hit = HitTestEngine.test(
        x,
        y,
        drawings,
        scaleManager,
        visibleCandles,
        timeframe,
        ctx,
        selectedDrawingId,
        hitTol
      );

      if (hit) {
        setSelectedDrawingId(hit.drawingId);
        markDirty('drawing');
        const drawing = drawings.find((d) => d.id === hit.drawingId);
        if (!drawing) return;

        if (hit.type === 'handle') {
          setDraggingHandle({ drawingId: hit.drawingId, handleType: hit.handleType! });
        } else if (hit.type === 'point') {
          setDraggingPoint({ drawingId: hit.drawingId, pointIndex: hit.pointIndex! });
        } else {
          setDraggingDrawing({
            drawingId: hit.drawingId,
            moveWhole: drawing.type !== 'callout',
            startPoints: drawing.points.map((p) => {
              const px = HitTestEngine.getXFromPoint(p, scaleManager, visibleCandles, timeframe);
              return {
                ...p,
                x: px ?? x,
                y: p.price !== undefined ? scaleManager.getY(p.price) : y,
              };
            }),
          });
        }
        return;
      }

      setSelectedDrawingId(null);
      markDirty('drawing');
      return;
    }

    // Creating new drawing tools
    if (activeTool === 'hline') {
      const newDrawing: Drawing = {
        id: `${Date.now()}`,
        type: 'hline',
        points: [{ x, y, time: clickTime, price, index }],
        color: theme.accentColor,
        lineWidth: 1.5,
      };
      addDrawing(newDrawing);
      setActiveTool('cursor');
      setSelectedDrawingId(newDrawing.id);
      return;
    }

    if (activeTool === 'text') {
      setTextInput({ x, y, time: clickTime, price });
      setTextInputValue('');
      setActiveTool('cursor');
      return;
    }

    if (activeTool === 'callout') {
      if (!currentDrawing) {
        setCurrentDrawing({
          id: `${Date.now()}`,
          type: 'callout',
          points: [{ x, y, time: clickTime, price }],
          color: theme.accentColor,
          backgroundColor: theme.accentColor,
          fontSize: 12,
          text: 'Ghi chú',
          settings: { padding: 8, borderWidth: 1 },
        });
      } else {
        const completed = {
          ...currentDrawing,
          points: [currentDrawing.points[0], { x, y, time: clickTime, price }],
        };
        addDrawing(completed);
        setCurrentDrawing(null);
        setActiveTool('cursor');
        setTextInput({ x, y, time: clickTime, price, drawingId: completed.id });
        setTextInputValue(completed.text || '');
      }
      return;
    }

    if (activeTool === 'long' || activeTool === 'short') {
      const isLong = activeTool === 'long';
      const minP = scaleManager.getPrice(chartHeight);
      const maxP = scaleManager.getPrice(0);
      const visibleRange = Math.max(Math.pow(10, -pricePrecision), maxP - minP);
      const defaultRisk = visibleRange * 0.1;
      const defaultReward = visibleRange * 0.2;

      const entryPrice = price;
      const tpPrice = isLong ? entryPrice + defaultReward : entryPrice - defaultReward;
      const slPrice = isLong ? entryPrice - defaultRisk : entryPrice + defaultRisk;
      const endIdx = adjustedIndex + 8;
      const endTime = TimeScaleConverter.getTimeFromIndex(endIdx, visibleCandles, timeframe);

      const newDrawing: Drawing = {
        id: `${Date.now()}`,
        type: activeTool,
        points: [
          { x, y, time: clickTime, price: entryPrice, index },
          { x: scaleManager.getX(endIdx), y, time: endTime, price: entryPrice, index: endIdx },
          { x, y: scaleManager.getY(tpPrice), time: clickTime, price: tpPrice, index },
          { x, y: scaleManager.getY(slPrice), time: clickTime, price: slPrice, index },
        ],
        color: isLong ? theme.bullColor : theme.bearColor,
        opacity: 0.2,
        status: 'PENDING',
        pnl: 0,
      };
      addDrawing(newDrawing);
      setActiveTool('cursor');
      setSelectedDrawingId(newDrawing.id);
      return;
    }

    // Trendline, Rectangle, Fibonacci (click-drag-release)
    setCurrentDrawing({
      id: `${Date.now()}`,
      type: activeTool,
      points: [
        { x, y, time: clickTime, price, index },
        { x, y, time: clickTime, price, index },
      ],
      color: theme.accentColor,
      lineWidth: activeTool === 'rectangle' ? 1 : 2,
      opacity: 0.16,
    });
  };

  const moveInteraction = (x: number, y: number, shiftKey: boolean, isTouch: boolean) => {
    const canvas = crosshairCanvasRef.current;
    if (!canvas) return;
    const chartWidth = dimensions.width - PRICE_AXIS_WIDTH;
    const chartHeight = dimensions.height - TIME_AXIS_HEIGHT;

    mousePosRef.current = { x, y };

    let targetX = x;
    let targetY = y;
    let targetPrice = scaleManager.getPrice(y);
    let targetIndex = scaleManager.getIndex(x);

    // Update OHLC legend only when hovered candle index changes
    const clampedIdx = Math.max(0, Math.min(visibleCandles.length - 1, targetIndex));
    if (visibleCandles.length > 0 && x < chartWidth && y < chartHeight) {
      if (clampedIdx !== lastLegendIdxRef.current) {
        lastLegendIdxRef.current = clampedIdx;
        setLegendIndex(clampedIdx);
      }
    }

    // Optional Shift magnet snap to nearest OHLC
    if (shiftKey && !isTouch && visibleCandles[targetIndex]) {
      const candle = visibleCandles[targetIndex];
      const ohlc = [candle.open, candle.high, candle.low, candle.close];
      let minDist = Infinity;
      let snapPrice = ohlc[0];
      for (const p of ohlc) {
        const dist = Math.abs(y - scaleManager.getY(p));
        if (dist < minDist) {
          minDist = dist;
          snapPrice = p;
        }
      }
      if (minDist < 36) {
        targetPrice = snapPrice;
        targetY = scaleManager.getY(snapPrice);
        targetX = scaleManager.getX(targetIndex);
        mousePosRef.current = { x: targetX, y: targetY };
      }
    }

    markDirty('crosshair');

    if (isScalingY) {
      const dy = y - lastMousePosRef.current.y;
      const scaleFactor = Math.exp(-dy * 0.005);
      const prevScaleY = viewStateRef.current.scaleY;
      const newScaleY = Math.max(0.05, Math.min(200, prevScaleY * scaleFactor));
      if (newScaleY !== prevScaleY) {
        const C = dimensions.height - 42;
        viewStateRef.current.offsetY =
          y - C + (C - y + viewStateRef.current.offsetY) * (newScaleY / prevScaleY);
        viewStateRef.current.scaleY = newScaleY;
        setViewState((prev) => (prev.autoScale ? { ...prev, autoScale: false } : prev));
        markDirty('all');
      }
      lastMousePosRef.current = { x, y };
      return;
    }

    if (isScalingX) {
      const dx = x - lastMousePosRef.current.x;
      const ratio = Math.exp(dx * 0.003);
      const prevScaleX = viewStateRef.current.scaleX;
      const newScaleX = Math.max(1, Math.min(200, prevScaleX * ratio));
      if (newScaleX !== prevScaleX) {
        viewStateRef.current.offsetX =
          (x + viewStateRef.current.offsetX) * (newScaleX / prevScaleX) - x;
        viewStateRef.current.scaleX = newScaleX;
        setViewState((prev) => (prev.autoScroll ? { ...prev, autoScroll: false } : prev));
        markDirty('all');
      }
      lastMousePosRef.current = { x, y };
      return;
    }

    if (activeTool === 'measure' && measurement) {
      const fIdx = scaleManager.getFractionalIndex(targetX);
      const time = TimeScaleConverter.getTimeFromIndex(fIdx, visibleCandles, timeframe);
      setMeasurement({
        ...measurement,
        end: { x: targetX, y: targetY, time, price: targetPrice, index: targetIndex },
      });
      return;
    }

    if (draggingPosition) {
      if (draggingPosition.type === 'entry') {
        updatePosition(draggingPosition.id, { entryPrice: targetPrice });
      } else if (draggingPosition.type === 'sl') {
        updatePosition(draggingPosition.id, { sl: targetPrice });
      } else if (draggingPosition.type === 'tp') {
        updatePosition(draggingPosition.id, { tp: targetPrice });
      }
      markDirty('overlay');
      return;
    }

    if (draggingHandle) {
      const drawing = drawings.find((d) => d.id === draggingHandle.drawingId);
      const ctx = canvas.getContext('2d');
      if (drawing && ctx) {
        const updates = DragManager.handleResize(
          drawing,
          draggingHandle.handleType,
          targetX,
          targetY,
          scaleManager,
          visibleCandles,
          timeframe,
          ctx
        );
        updateDrawing(drawing.id, updates);
      }
      return;
    }

    if (draggingPoint) {
      const drawing = drawings.find((d) => d.id === draggingPoint.drawingId);
      if (drawing) {
        const updates = DragManager.handlePointDrag(
          drawing,
          draggingPoint.pointIndex,
          targetX,
          targetY,
          scaleManager,
          visibleCandles,
          timeframe
        );
        updateDrawing(drawing.id, updates);
      }
      return;
    }

    if (draggingDrawing) {
      const dx = x - lastMousePosRef.current.x;
      const dy = y - lastMousePosRef.current.y;
      const drawing = drawings.find((d) => d.id === draggingDrawing.drawingId);
      if (drawing) {
        const updates = DragManager.handleDrag(
          drawing,
          dx,
          dy,
          draggingDrawing.startPoints,
          scaleManager,
          visibleCandles,
          timeframe,
          draggingDrawing.moveWhole
        );
        updateDrawing(drawing.id, updates);
      }
      return;
    }

    if (currentDrawing) {
      const fIdx = scaleManager.getFractionalIndex(targetX);
      const time = TimeScaleConverter.getTimeFromIndex(fIdx, visibleCandles, timeframe);
      if (currentDrawing.type === 'callout') {
        setCurrentDrawing({
          ...currentDrawing,
          points: [currentDrawing.points[0], { x: targetX, y: targetY, time, price: targetPrice, index: targetIndex }],
        });
      } else {
        setCurrentDrawing({
          ...currentDrawing,
          points: [currentDrawing.points[0], { x: targetX, y: targetY, time, price: targetPrice, index: targetIndex }],
        });
      }
      return;
    }

    if (isDragging && activeTool === 'cursor') {
      const dx = x - lastMousePosRef.current.x;
      const dy = y - lastMousePosRef.current.y;
      viewStateRef.current.offsetX -= dx;
      viewStateRef.current.offsetY += dy;
      setViewState((prev) =>
        prev.autoScroll || prev.autoScale ? { ...prev, autoScroll: false, autoScale: false } : prev
      );
      markDirty('all');
      lastMousePosRef.current = { x, y };
      return;
    }

    // Hover detection for cursor feedback & Long/Short R:R bubble
    let nextCursor = 'crosshair';
    if (x > chartWidth) {
      nextCursor = 'ns-resize';
      if (hoveredDrawingIdRef.current !== null) {
        hoveredDrawingIdRef.current = null;
        setHoveredDrawingId(null);
      }
    } else if (y > chartHeight) {
      nextCursor = 'ew-resize';
      if (hoveredDrawingIdRef.current !== null) {
        hoveredDrawingIdRef.current = null;
        setHoveredDrawingId(null);
      }
    } else {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Check position line hover first for intuitive drag feedback
        let overPosition = false;
        for (const pos of positions) {
          if (
            Math.abs(y - scaleManager.getY(pos.entryPrice)) < 7 ||
            (pos.sl !== undefined && Math.abs(y - scaleManager.getY(pos.sl)) < 7) ||
            (pos.tp !== undefined && Math.abs(y - scaleManager.getY(pos.tp)) < 7)
          ) {
            overPosition = true;
            break;
          }
        }
        if (overPosition) {
          nextCursor = 'ns-resize';
        } else {
          const hit = HitTestEngine.test(
            x,
            y,
            drawings,
            scaleManager,
            visibleCandles,
            timeframe,
            ctx,
            selectedDrawingId
          );
          const hitId = hit ? hit.drawingId : null;
          if (hitId !== hoveredDrawingIdRef.current) {
            hoveredDrawingIdRef.current = hitId;
            setHoveredDrawingId(hitId);
          }
          if (hit && activeTool === 'cursor') {
            nextCursor = hit.type === 'handle' || hit.type === 'point' ? 'grab' : 'pointer';
          }
        }
      }
    }
    if (!isTouch) canvas.style.cursor = nextCursor;
  };

  const endInteraction = () => {
    if (
      currentDrawing &&
      currentDrawing.type !== 'long' &&
      currentDrawing.type !== 'short' &&
      currentDrawing.type !== 'callout'
    ) {
      const p1 = currentDrawing.points[0];
      const p2 = currentDrawing.points[1];
      const dx = p1 && p2 ? Math.abs((p2.x ?? 0) - (p1.x ?? 0)) : 0;
      const dy = p1 && p2 ? Math.abs((p2.y ?? 0) - (p1.y ?? 0)) : 0;
      // Guard against accidental zero-size single taps/clicks creating invisible drawings
      if (dx >= 6 || dy >= 6) {
        addDrawing(currentDrawing);
        setSelectedDrawingId(currentDrawing.id);
      }
      setCurrentDrawing(null);
      setActiveTool('cursor');
    }
    setIsDragging(false);
    setIsScalingY(false);
    setIsScalingX(false);
    setDraggingPoint(null);
    setDraggingPosition(null);
    setDraggingDrawing(null);
    setDraggingHandle(null);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isTouchActiveRef.current) return;
    const rect = crosshairCanvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    startInteraction(e.clientX - rect.left, e.clientY - rect.top, false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isTouchActiveRef.current) return;
    const rect = crosshairCanvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    moveInteraction(e.clientX - rect.left, e.clientY - rect.top, e.shiftKey, false);
  };

  const handleMouseUp = () => {
    if (isTouchActiveRef.current) return;
    endInteraction();
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    const rect = crosshairCanvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x > dimensions.width - PRICE_AXIS_WIDTH) {
      e.preventDefault();
      viewStateRef.current.scaleY = 1;
      viewStateRef.current.offsetY = 0;
      setViewState((prev) => ({ ...prev, autoScale: true }));
      markDirty('all');
    } else if (y > dimensions.height - TIME_AXIS_HEIGHT) {
      e.preventDefault();
      viewStateRef.current.scaleX = 10;
      setViewState((prev) => ({ ...prev, autoScroll: true }));
      markDirty('all');
    }
  };

  const triggerDoubleTap = (x: number, y: number) => {
    const canvas = crosshairCanvasRef.current;
    if (!canvas) return;
    if (x > dimensions.width - PRICE_AXIS_WIDTH) {
      viewStateRef.current.scaleY = 1;
      viewStateRef.current.offsetY = 0;
      setViewState((prev) => ({ ...prev, autoScale: true }));
      markDirty('all');
      return;
    }
    if (y > dimensions.height - TIME_AXIS_HEIGHT) {
      viewStateRef.current.scaleX = 10;
      setViewState((prev) => ({ ...prev, autoScroll: true }));
      markDirty('all');
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const hit = HitTestEngine.test(
      x,
      y,
      drawings,
      scaleManager,
      visibleCandles,
      timeframe,
      ctx,
      selectedDrawingId,
      isTouchActiveRef.current ? 20 : 10
    );
    if (hit && (hit.type === 'body' || hit.type === 'handle')) {
      const drawing = drawings.find((d) => d.id === hit.drawingId);
      if (drawing && (drawing.type === 'text' || drawing.type === 'callout')) {
        const p = drawing.points[drawing.type === 'callout' ? 1 : 0] || drawing.points[0];
        setTextInput({ x, y, time: p.time!, price: p.price!, drawingId: drawing.id });
        setTextInputValue(drawing.text || '');
      }
    }
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    const rect = crosshairCanvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    triggerDoubleTap(e.clientX - rect.left, e.clientY - rect.top);
  };

  interactionRef.current = {
    start: startInteraction,
    move: moveInteraction,
    end: endInteraction,
    doubleTap: triggerDoubleTap,
  };

  // Native non-passive touch listeners for smooth 1-finger pan/draw/drag & 2-finger pinch zoom
  useEffect(() => {
    const canvas = crosshairCanvasRef.current;
    if (!canvas) return;

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      e.preventDefault();
      isTouchActiveRef.current = true;
      const rect = canvas.getBoundingClientRect();

      if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        pinchStateRef.current = {
          dist: Math.max(10, getTouchDist(t1, t2)),
          midX: (t1.clientX + t2.clientX) / 2 - rect.left,
        };
        setIsDragging(false);
        setIsScalingX(false);
        setIsScalingY(false);
        return;
      }

      pinchStateRef.current = null;
      const t = e.touches[0];
      const x = t.clientX - rect.left;
      const y = t.clientY - rect.top;

      // Double-tap detection for axis reset / text edit
      const now = Date.now();
      const prev = lastTapRef.current;
      if (prev && now - prev.time < 280 && Math.hypot(x - prev.x, y - prev.y) < 28) {
        lastTapRef.current = null;
        interactionRef.current.doubleTap(x, y);
        return;
      }
      lastTapRef.current = { time: now, x, y };

      interactionRef.current.start(x, y, true);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();

      if (e.touches.length === 2 && pinchStateRef.current) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.max(10, getTouchDist(t1, t2));
        const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
        const ratio = dist / pinchStateRef.current.dist;
        const oldScaleX = viewStateRef.current.scaleX;
        const newScaleX = Math.max(1.5, Math.min(180, oldScaleX * ratio));

        if (newScaleX !== oldScaleX) {
          viewStateRef.current.offsetX =
            (midX + viewStateRef.current.offsetX) * (newScaleX / oldScaleX) - midX;
          viewStateRef.current.scaleX = newScaleX;
        }
        // Also gently pan horizontally as the pinch center moves
        viewStateRef.current.offsetX -= midX - pinchStateRef.current.midX;
        pinchStateRef.current = { dist, midX };

        setViewState((prev) => (prev.autoScroll ? { ...prev, autoScroll: false } : prev));
        markDirty('all');
        return;
      }

      const t = e.touches[0];
      interactionRef.current.move(t.clientX - rect.left, t.clientY - rect.top, false, true);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStateRef.current = null;
      }
      if (e.touches.length === 0) {
        interactionRef.current.end();
        // Keep touch guard briefly so synthesized mouse events are ignored
        window.setTimeout(() => {
          isTouchActiveRef.current = false;
        }, 250);
      }
    };

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd);
    canvas.addEventListener('touchcancel', onTouchEnd);
    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [markDirty]);

  // Mouse wheel zoom/pan
  useEffect(() => {
    const canvas = crosshairCanvasRef.current;
    if (!canvas) return;

    const handleWheelRaw = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const delta = -e.deltaY;
      const ratio = delta > 0 ? 1.1 : 1 / 1.1;

      if (e.altKey) {
        const oldScaleY = viewStateRef.current.scaleY;
        const newScaleY = Math.max(0.05, Math.min(200, oldScaleY * ratio));
        if (newScaleY !== oldScaleY) {
          const C = dimensions.height - 42;
          viewStateRef.current.offsetY =
            mouseY - C + (C - mouseY + viewStateRef.current.offsetY) * (newScaleY / oldScaleY);
          viewStateRef.current.scaleY = newScaleY;
          setViewState((prev) => (prev.autoScale ? { ...prev, autoScale: false } : prev));
          markDirty('all');
        }
      } else if (e.shiftKey) {
        viewStateRef.current.offsetX -= delta;
        setViewState((prev) => (prev.autoScroll ? { ...prev, autoScroll: false } : prev));
        markDirty('all');
      } else {
        const oldScaleX = viewStateRef.current.scaleX;
        const newScaleX = Math.max(1, Math.min(200, oldScaleX * ratio));
        if (newScaleX !== oldScaleX) {
          viewStateRef.current.offsetX =
            (mouseX + viewStateRef.current.offsetX) * (newScaleX / oldScaleX) - mouseX;
          viewStateRef.current.scaleX = newScaleX;
          setViewState((prev) => (prev.autoScroll ? { ...prev, autoScroll: false } : prev));
          markDirty('all');
        }
      }
    };

    canvas.addEventListener('wheel', handleWheelRaw, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheelRaw);
  }, [dimensions.height, markDirty]);

  const activeOHLCIndex =
    legendIndex !== null && visibleCandles[legendIndex]
      ? legendIndex
      : visibleCandles.length - 1;
  const activeOHLC = visibleCandles[activeOHLCIndex];
  const isLatestBar = activeOHLCIndex === visibleCandles.length - 1;
  const ohlcChange = activeOHLC ? activeOHLC.close - activeOHLC.open : 0;
  const ohlcPct = activeOHLC && activeOHLC.open !== 0 ? (ohlcChange / activeOHLC.open) * 100 : 0;
  const ohlcColorClass =
    ohlcChange > 0 ? 'text-bull' : ohlcChange < 0 ? 'text-bear' : 'text-text-secondary';
  const baseTfLabel =
    baseMinutes < 60
      ? `${baseMinutes}m`
      : baseMinutes === 60
        ? '1h'
        : baseMinutes === 240
          ? '4h'
          : baseMinutes === 1440
            ? 'D'
            : baseMinutes >= 40000
              ? 'M'
              : 'W';

  return (
    <div ref={containerRef} className="w-full h-full relative bg-bg-primary overflow-hidden">
      <canvas ref={bgCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas ref={candleCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas ref={drawingCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas ref={overlayCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas
        ref={crosshairCanvasRef}
        className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onMouseLeave={() => {
          mousePosRef.current = { x: -1, y: -1 };
          lastLegendIdxRef.current = -1;
          setLegendIndex(null);
          if (hoveredDrawingIdRef.current !== null) {
            hoveredDrawingIdRef.current = null;
            setHoveredDrawingId(null);
          }
          markDirty('crosshair');
        }}
      />

      {/* TradingView-style clean top-left OHLC legend with exact UTC time & forming status */}
      {visibleCandles.length > 0 && activeOHLC && (
        <div className="absolute top-2 left-2.5 sm:top-2.5 sm:left-3 z-10 pointer-events-none max-w-[calc(100%-78px)] flex flex-wrap items-center gap-x-1.5 sm:gap-x-2.5 gap-y-0.5 text-[10px] sm:text-[11px] select-none">
          <span className="font-semibold text-text-primary tracking-tight">
            {activeSymbol || 'Chart'}
          </span>
          <span className="text-text-secondary">·</span>
          <span className="font-medium text-text-secondary">{timeframe}</span>
          {isSubBaseTimeframe && (
            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
              (gốc {baseTfLabel})
            </span>
          )}
          <span className="font-mono tabular-nums text-[10px] text-text-secondary hidden md:inline">
            {formatCrosshairTime(activeOHLC.time)} UTC
          </span>
          <div className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 font-mono tabular-nums text-[10px] sm:text-[11px]">
            <span className="text-text-secondary">
              O <span className={ohlcColorClass}>{formatPrice(activeOHLC.open, pricePrecision)}</span>
            </span>
            <span className="text-text-secondary">
              H <span className={ohlcColorClass}>{formatPrice(activeOHLC.high, pricePrecision)}</span>
            </span>
            <span className="text-text-secondary">
              L <span className={ohlcColorClass}>{formatPrice(activeOHLC.low, pricePrecision)}</span>
            </span>
            <span className="text-text-secondary">
              C <span className={ohlcColorClass}>{formatPrice(activeOHLC.close, pricePrecision)}</span>
            </span>
            <span className={`${ohlcColorClass} hidden sm:inline`}>
              {ohlcChange > 0 ? '+' : ''}
              {formatPrice(ohlcChange, pricePrecision)} ({ohlcPct.toFixed(2)}%)
            </span>
          </div>
          {isLatestBar && formingInfo && formingInfo.isForming && (
            <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded font-mono tabular-nums">
              Đang chạy {formingInfo.includedBars}
              {formingInfo.expectedBars ? `/${formingInfo.expectedBars}` : ''}
            </span>
          )}
          {isLatestBar &&
            formingInfo &&
            !formingInfo.isForming &&
            formingInfo.expectedBars !== null &&
            formingInfo.includedBars < formingInfo.expectedBars && (
              <span
                className="text-[10px] font-medium text-text-secondary bg-bg-elevated px-1.5 py-0.5 rounded font-mono tabular-nums"
                title="Dữ liệu CSV bị thiếu nến con trong khung giờ này"
              >
                Thiếu nến {formingInfo.includedBars}/{formingInfo.expectedBars}
              </span>
            )}
        </div>
      )}

      {/* QuickTrade Overlay for selected Long/Short drawing */}
      {selectedDrawingId &&
        !currentDrawing &&
        (() => {
          const drawing = drawings.find((d) => d.id === selectedDrawingId);
          if (!drawing || (drawing.type !== 'long' && drawing.type !== 'short')) return null;
          const p1 = drawing.points[0];
          const x = HitTestEngine.getXFromPoint(p1, scaleManager, visibleCandles, timeframe);
          if (x === undefined) return null;
          const y = scaleManager.getY(p1.price!);
          const chartWidth = dimensions.width - PRICE_AXIS_WIDTH;
          const chartHeight = dimensions.height - TIME_AXIS_HEIGHT;

          if (x < -10 || x > chartWidth || y < 0 || y > chartHeight) return null;

          return (
            <div
              className="absolute z-20 flex items-center gap-1"
              style={{
                left: Math.max(8, Math.min(chartWidth - 135, x + 10)),
                top: Math.max(32, y - 42),
              }}
            >
              <button
                onClick={() => {
                  const isLong = drawing.type === 'long';
                  setTradeParams({
                    type: isLong ? 'BUY' : 'SELL',
                    entry: drawing.points[0].price!,
                    sl: drawing.points[3].price!,
                    tp: drawing.points[2].price!,
                  });
                  setShowTradeConfirm(true);
                }}
                className="px-2.5 py-1 bg-accent hover:bg-accent-hover text-white text-[10px] font-semibold rounded shadow-md transition-colors whitespace-nowrap"
              >
                Đặt lệnh
              </button>
              <button
                onClick={() => {
                  deleteDrawing(drawing.id);
                  setSelectedDrawingId(null);
                }}
                className="px-2 py-1 bg-bg-secondary border border-border text-text-primary hover:text-bear text-[10px] font-medium rounded shadow-md transition-colors whitespace-nowrap"
              >
                Xóa
              </button>
            </div>
          );
        })()}

      {/* Trade Confirmation Dialog */}
      {showTradeConfirm && tradeParams && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px]">
          <div className="bg-bg-secondary border border-border rounded-xl shadow-2xl p-5 w-[320px]">
            <h3 className="text-sm font-semibold mb-4 text-text-primary">
              Xác nhận lệnh {tradeParams.type} Limit · {activeSymbol}
            </h3>

            <div className="space-y-2.5 mb-5 text-xs">
              <div className="flex justify-between">
                <span className="text-text-secondary">Giá vào lệnh (Entry)</span>
                <span className="font-mono tabular-nums text-text-primary">
                  {formatPrice(tradeParams.entry, pricePrecision)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Cắt lỗ (SL)</span>
                <span className="font-mono tabular-nums text-bear">
                  {formatPrice(tradeParams.sl, pricePrecision)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Chốt lời (TP)</span>
                <span className="font-mono tabular-nums text-bull">
                  {formatPrice(tradeParams.tp, pricePrecision)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-border">
                <span className="text-text-secondary">Rủi ro tối đa</span>
                <span className="font-mono tabular-nums font-semibold text-text-primary">
                  ${tradeAmount}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setShowTradeConfirm(false)}
                className="flex-1 px-4 py-2 bg-bg-primary border border-border text-text-primary rounded-lg text-xs font-medium hover:opacity-80 transition-opacity"
              >
                Hủy
              </button>
              <button
                onClick={() => {
                  if (!currentCandle) return;
                  openPosition({
                    symbol: activeSymbol || 'CUSTOM',
                    type: tradeParams.type,
                    mode: 'LIMIT',
                    entryPrice: tradeParams.entry,
                    entryTime: currentCandle.time,
                    size: tradeAmount,
                    sl: tradeParams.sl,
                    tp: tradeParams.tp,
                  });
                  setShowTradeConfirm(false);
                  showToast(`Đã đặt lệnh ${tradeParams.type} Limit`, 'success');
                }}
                className="flex-1 px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-semibold transition-colors"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      <DrawingSettings />

      {/* Viewport reset indicators */}
      <div className="absolute bottom-[36px] right-[74px] flex flex-col gap-1 pointer-events-none items-end z-10">
        {!viewState.autoScroll && baseCandles.length > 0 && (
          <button
            onClick={() => {
              const chartWidth = Math.max(100, dimensions.width - PRICE_AXIS_WIDTH);
              viewStateRef.current.offsetX = Math.max(
                0,
                adjustedIndex * viewStateRef.current.scaleX - chartWidth + 130
              );
              setViewState((prev) => ({ ...prev, autoScroll: true, rightIndex: adjustedIndex }));
              markDirty('all');
            }}
            className="pointer-events-auto bg-accent hover:bg-accent-hover text-white text-[10px] font-semibold px-2.5 py-1 rounded shadow-md transition-colors"
            title="Quay về nến hiện tại"
          >
            Về hiện tại
          </button>
        )}
        {!viewState.autoScale && baseCandles.length > 0 && (
          <button
            onClick={() => {
              viewStateRef.current.scaleY = 1;
              viewStateRef.current.offsetY = 0;
              setViewState((prev) => ({ ...prev, autoScale: true }));
              markDirty('all');
            }}
            className="pointer-events-auto bg-bg-secondary hover:bg-bg-primary text-text-primary text-[10px] font-semibold px-2.5 py-1 rounded border border-border shadow-md transition-colors"
            title="Tự động căn tỉ lệ giá"
          >
            Auto
          </button>
        )}
      </div>

      {/* Text / Callout input overlay */}
      {textInput && (
        <div
          className="absolute z-[200] bg-bg-secondary border border-border rounded-lg shadow-2xl p-2 flex flex-col gap-2"
          style={{
            left: Math.max(8, Math.min(dimensions.width - 240, textInput.x)),
            top: Math.max(8, Math.min(dimensions.height - 160, textInput.y)),
          }}
        >
          <textarea
            autoFocus
            value={textInputValue}
            onChange={(e) => setTextInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                saveTextInput();
              } else if (e.key === 'Escape') {
                setTextInput(null);
                setActiveTool('cursor');
              }
            }}
            className="bg-bg-primary text-text-primary text-xs p-2 outline-none border border-border rounded min-w-[200px] min-h-[76px] resize-both"
            placeholder="Nhập nội dung... (Ctrl+Enter để lưu)"
          />
          <div className="flex justify-end gap-1.5">
            <button
              onClick={() => {
                setTextInput(null);
                setActiveTool('cursor');
              }}
              className="px-2.5 py-1 text-[11px] text-text-secondary hover:text-text-primary"
            >
              Hủy
            </button>
            <button
              onClick={saveTextInput}
              className="px-2.5 py-1 text-[11px] bg-accent hover:bg-accent-hover text-white rounded font-medium"
            >
              Lưu
            </button>
          </div>
        </div>
      )}

      {/* Clean Empty State */}
      {baseCandles.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-bg-primary z-30 select-none">
          <div className="flex flex-col items-center gap-3 p-6 max-w-sm text-center">
            <div className="w-11 h-11 rounded-xl bg-accent/10 border border-accent/25 flex items-center justify-center text-accent">
              <Upload size={20} />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-text-primary">Chưa có dữ liệu nến</h4>
              <p className="text-xs text-text-secondary leading-relaxed">
                Nạp file CSV từ MT4, MT5 hoặc TradingView để bắt đầu luyện tập trên biểu đồ trống.
              </p>
            </div>
            <button
              onClick={() => setIsDatasetModalOpen(true)}
              className="mt-1 px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-2"
            >
              <Upload size={14} />
              <span>Nạp file CSV</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  function saveTextInput() {
    if (textInput && textInputValue.trim()) {
      if (textInput.drawingId) {
        updateDrawing(textInput.drawingId, { text: textInputValue.trim() });
      } else {
        addDrawing({
          id: `${Date.now()}`,
          type: 'text',
          points: [
            { x: textInput.x, y: textInput.y, time: textInput.time, price: textInput.price },
            { x: textInput.x, y: textInput.y, time: textInput.time, price: textInput.price },
          ],
          text: textInputValue.trim(),
          color: theme.textColor,
          fontSize: 13,
        });
      }
    }
    setTextInput(null);
    setActiveTool('cursor');
  }
};
