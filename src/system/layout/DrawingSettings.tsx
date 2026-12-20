import React, { useState, useEffect } from 'react';
import { useChartStore } from '../store/chartStore';
import { DEFAULT_FIB_LEVELS, FibLevel, getFibLevels } from '../../chart/modules/interaction/HitTestEngine';
import {
  Trash2,
  Type,
  Palette,
  Square,
  Minus,
  BringToFront,
  SendToBack,
  SlidersHorizontal,
  ArrowUpDown,
  MoveRight,
} from 'lucide-react';

const ZONE_KEY_OPTIONS = ['M5', 'M15', 'H1', 'H4', 'D', 'W'] as const;

export const DrawingSettings: React.FC = () => {
  const {
    selectedDrawingId,
    drawings,
    updateDrawing,
    deleteDrawing,
    bringToFront,
    sendToBack,
  } = useChartStore();

  const [showFibLevels, setShowFibLevels] = useState(false);

  const selectedDrawing = drawings.find((d) => d.id === selectedDrawingId);

  useEffect(() => {
    setShowFibLevels(false);
  }, [selectedDrawingId]);

  if (!selectedDrawing) return null;

  const colors = ['#2962ff', '#089981', '#f23645', '#f59e0b', '#787b86', '#131722', '#ffffff'];

  const isFib = selectedDrawing.type === 'fibonacci';
  const isRect = selectedDrawing.type === 'rectangle';
  const activeZoneKey = selectedDrawing.settings?.zoneKey as string | undefined;
  const currentFibLevels: FibLevel[] = getFibLevels(selectedDrawing);
  const extendRight = Boolean(selectedDrawing.settings?.extendRight);

  const toggleZoneKey = (key: string) => {
    const isSame = activeZoneKey === key;
    updateDrawing(selectedDrawing.id, {
      text: isSame ? undefined : `KEY ${key}`,
      settings: {
        ...selectedDrawing.settings,
        zoneKey: isSame ? undefined : key,
      },
    });
  };

  const updateFibLevel = (idx: number, patch: Partial<FibLevel>) => {
    const next = currentFibLevels.map((lvl, i) => (i === idx ? { ...lvl, ...patch } : lvl));
    updateDrawing(selectedDrawing.id, {
      settings: { ...selectedDrawing.settings, levels: next },
    });
  };

  const flipFib = () => {
    if (selectedDrawing.points.length < 2) return;
    const [p1, p2] = selectedDrawing.points;
    updateDrawing(selectedDrawing.id, {
      points: [
        { ...p1, price: p2.price, y: p2.y },
        { ...p2, price: p1.price, y: p1.y },
      ],
    });
  };

  return (
    <div className="absolute top-2.5 sm:top-3 left-1/2 -translate-x-1/2 z-[100] max-w-[calc(100%-16px)] flex flex-col items-center gap-1.5">
      <div className="bg-bg-elevated/95 backdrop-blur-sm border border-border rounded-lg shadow-xl px-1.5 sm:px-2 py-1 flex items-center gap-1 sm:gap-1.5 flex-wrap justify-center">
        {/* Stroke colors */}
        <div className="flex items-center gap-1 pr-1.5 border-r border-border">
          {colors.map((color) => (
            <button
              key={color}
              onClick={() => updateDrawing(selectedDrawing.id, { color })}
              className={`w-4 h-4 sm:w-4 sm:h-4 rounded-full border border-border/80 transition-transform hover:scale-110 cursor-pointer ${
                selectedDrawing.color === color
                  ? 'ring-2 ring-accent ring-offset-1 ring-offset-bg-elevated'
                  : ''
              }`}
              style={{ backgroundColor: color }}
              title={`Màu ${color}`}
            />
          ))}
        </div>

        {/* Font size */}
        {(selectedDrawing.type === 'text' || selectedDrawing.type === 'callout') && (
          <div className="flex items-center gap-1 px-1 border-r border-border">
            <Type size={13} className="text-text-secondary" />
            <select
              value={selectedDrawing.fontSize || 14}
              onChange={(e) =>
                updateDrawing(selectedDrawing.id, { fontSize: Number(e.target.value) })
              }
              className="bg-bg-primary border border-border rounded text-[11px] text-text-primary px-1 py-0.5 outline-none tabular-nums"
            >
              {[10, 12, 14, 16, 18, 20, 24, 32].map((size) => (
                <option key={size} value={size}>
                  {size}px
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Background fill */}
        {(selectedDrawing.type === 'text' ||
          selectedDrawing.type === 'callout' ||
          selectedDrawing.type === 'rectangle' ||
          selectedDrawing.type === 'long' ||
          selectedDrawing.type === 'short') && (
          <div className="flex items-center gap-1 px-1 border-r border-border" title="Màu nền">
            <Palette size={13} className="text-text-secondary" />
            <input
              type="color"
              value={
                selectedDrawing.backgroundColor?.startsWith('#')
                  ? selectedDrawing.backgroundColor
                  : '#2962ff'
              }
              onChange={(e) =>
                updateDrawing(selectedDrawing.id, { backgroundColor: e.target.value })
              }
              className="w-5 h-5 rounded border border-border bg-transparent cursor-pointer"
            />
          </div>
        )}

        {/* Opacity (also works for Fibonacci shaded zones) */}
        {(selectedDrawing.type === 'rectangle' ||
          selectedDrawing.type === 'long' ||
          selectedDrawing.type === 'short' ||
          selectedDrawing.type === 'callout' ||
          isFib) && (
          <div className="flex items-center gap-1 px-1 border-r border-border" title="Độ mờ nền">
            <Square size={12} className="text-text-secondary" />
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={selectedDrawing.opacity ?? 0.16}
              onChange={(e) =>
                updateDrawing(selectedDrawing.id, { opacity: Number(e.target.value) })
              }
              className="w-12 sm:w-16 accent-accent cursor-pointer"
            />
          </div>
        )}

        {/* Line width */}
        <div className="flex items-center gap-1 px-1 border-r border-border" title="Độ dày nét">
          <Minus size={13} className="text-text-secondary" />
          <select
            value={selectedDrawing.lineWidth || (isFib ? 1 : 2)}
            onChange={(e) =>
              updateDrawing(selectedDrawing.id, { lineWidth: Number(e.target.value) })
            }
            className="bg-bg-primary border border-border rounded text-[11px] text-text-primary px-1 py-0.5 outline-none tabular-nums"
          >
            {[1, 2, 3, 4, 5].map((w) => (
              <option key={w} value={w}>
                {w}px
              </option>
            ))}
          </select>
        </div>

        {/* Rectangle Key Timeframe tags (M5 / M15 / H1 / H4 / D / W) */}
        {isRect && (
          <div className="flex items-center gap-0.5 px-1 border-r border-border" title="Đánh dấu Key theo khung thời gian (bấm lại để bỏ)">
            <span className="text-[10px] font-semibold text-text-secondary mr-0.5 hidden sm:inline">
              Key
            </span>
            {ZONE_KEY_OPTIONS.map((key) => {
              const isSelectedKey = activeZoneKey === key;
              return (
                <button
                  key={key}
                  onClick={() => toggleZoneKey(key)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                    isSelectedKey
                      ? 'bg-accent text-white'
                      : 'bg-bg-primary text-text-secondary border border-border hover:text-text-primary hover:border-accent/50'
                  }`}
                  title={isSelectedKey ? `Bỏ nhãn KEY ${key}` : `Đánh dấu KEY ${key}`}
                >
                  {key}
                </button>
              );
            })}
          </div>
        )}

        {/* Fibonacci quick actions */}
        {isFib && (
          <div className="flex items-center gap-1">
            <button
              onClick={flipFib}
              className="px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 border bg-bg-primary text-text-primary border-border hover:border-accent/50 transition-colors cursor-pointer"
              title="Đảo ngược mốc 0 ↔ 1"
            >
              <ArrowUpDown size={12} />
              <span className="hidden sm:inline">Đảo</span>
            </button>

            <button
              onClick={() =>
                updateDrawing(selectedDrawing.id, {
                  settings: { ...selectedDrawing.settings, extendRight: !extendRight },
                })
              }
              className={`px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors cursor-pointer ${
                extendRight
                  ? 'bg-accent text-white border-accent'
                  : 'bg-bg-primary text-text-primary border-border hover:border-accent/50'
              }`}
              title="Kéo dài các đường Fibonacci sang phải"
            >
              <MoveRight size={12} />
              <span className="hidden sm:inline">Kéo dài</span>
            </button>

            <button
              onClick={() => setShowFibLevels((v) => !v)}
              className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors cursor-pointer ${
                showFibLevels
                  ? 'bg-accent text-white border-accent'
                  : 'bg-bg-primary text-text-primary border-border hover:border-accent/50'
              }`}
              title="Cài đặt các mốc Fibonacci"
            >
              <SlidersHorizontal size={12} />
              <span>Mốc</span>
            </button>
          </div>
        )}

        {/* Layer ordering (hide on tiny phones to save space) */}
        <div className="hidden sm:flex items-center gap-0.5 px-1 border-l border-border">
          <button
            onClick={() => bringToFront(selectedDrawing.id)}
            className="tv-button w-7 h-7"
            title="Đưa lên trên cùng"
          >
            <BringToFront size={14} />
          </button>
          <button
            onClick={() => sendToBack(selectedDrawing.id)}
            className="tv-button w-7 h-7"
            title="Đưa xuống dưới cùng"
          >
            <SendToBack size={14} />
          </button>
        </div>

        <button
          onClick={() => deleteDrawing(selectedDrawing.id)}
          className="tv-button w-7 h-7 hover:text-bear hover:bg-bear/10"
          title="Xóa (Delete)"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* Collapsible Fibonacci levels editor */}
      {isFib && showFibLevels && (
        <div className="bg-bg-elevated border border-border rounded-lg shadow-xl p-2.5 w-60 max-w-[92vw] space-y-1.5">
          <div className="flex items-center justify-between pb-1 border-b border-border">
            <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
              Các mốc Fibonacci
            </span>
            <button
              onClick={() =>
                updateDrawing(selectedDrawing.id, {
                  settings: { ...selectedDrawing.settings, levels: DEFAULT_FIB_LEVELS },
                })
              }
              className="text-[10px] text-accent hover:underline cursor-pointer"
            >
              Mặc định
            </button>
          </div>
          <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5">
            {currentFibLevels.map((lvl, idx) => (
              <div
                key={lvl.level}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-bg-primary/70 border border-border/50"
              >
                <label className="flex items-center gap-2 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={lvl.enabled}
                    onChange={(e) => updateFibLevel(idx, { enabled: e.target.checked })}
                    className="accent-accent w-4 h-4 sm:w-3.5 sm:h-3.5 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-text-primary tabular-nums">
                    {lvl.level}
                  </span>
                </label>
                <input
                  type="color"
                  value={lvl.color.startsWith('#') ? lvl.color : '#787b86'}
                  onChange={(e) => updateFibLevel(idx, { color: e.target.value })}
                  className="w-6 h-5 rounded border border-border bg-transparent cursor-pointer"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
