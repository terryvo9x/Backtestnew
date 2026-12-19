import React, { useState, useEffect } from 'react';
import { useChartStore } from '../store/chartStore';
import { DEFAULT_FIB_LEVELS } from '../../chart/modules/rendering/DrawingRenderer';
import {
  Trash2,
  Type,
  Palette,
  Square,
  Minus,
  BringToFront,
  SendToBack,
  SlidersHorizontal,
} from 'lucide-react';

interface FibLevel {
  level: number;
  color: string;
  enabled: boolean;
}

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

  const currentFibLevels: FibLevel[] =
    selectedDrawing.settings?.levels?.length > 0
      ? selectedDrawing.settings.levels
      : DEFAULT_FIB_LEVELS;

  const updateFibLevel = (idx: number, patch: Partial<FibLevel>) => {
    const next = currentFibLevels.map((lvl, i) => (i === idx ? { ...lvl, ...patch } : lvl));
    updateDrawing(selectedDrawing.id, {
      settings: { ...selectedDrawing.settings, levels: next },
    });
  };

  return (
    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[100] max-w-[calc(100%-24px)] flex flex-col items-center gap-1.5">
      <div className="bg-bg-elevated border border-border rounded-lg shadow-xl px-2 py-1 flex items-center gap-1.5 flex-wrap justify-center">
        {/* Stroke colors */}
        <div className="flex items-center gap-1 pr-1.5 border-r border-border">
          {colors.map((color) => (
            <button
              key={color}
              onClick={() => updateDrawing(selectedDrawing.id, { color })}
              className={`w-4 h-4 rounded-full border border-border/80 transition-transform hover:scale-110 cursor-pointer ${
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
          <div className="flex items-center gap-1 px-1.5 border-r border-border">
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
          <div className="flex items-center gap-1 px-1.5 border-r border-border" title="Màu nền">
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

        {/* Opacity */}
        {(selectedDrawing.type === 'rectangle' ||
          selectedDrawing.type === 'long' ||
          selectedDrawing.type === 'short' ||
          selectedDrawing.type === 'callout') && (
          <div className="flex items-center gap-1.5 px-1.5 border-r border-border" title="Độ mờ nền">
            <Square size={13} className="text-text-secondary" />
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={selectedDrawing.opacity ?? 0.15}
              onChange={(e) =>
                updateDrawing(selectedDrawing.id, { opacity: Number(e.target.value) })
              }
              className="w-16 accent-accent cursor-pointer"
            />
          </div>
        )}

        {/* Line width */}
        <div className="flex items-center gap-1 px-1.5 border-r border-border" title="Độ dày nét">
          <Minus size={13} className="text-text-secondary" />
          <select
            value={selectedDrawing.lineWidth || 2}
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

        {/* Fibonacci levels popover trigger */}
        {selectedDrawing.type === 'fibonacci' && (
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
            <span>Mốc Fib</span>
          </button>
        )}

        {/* Layer ordering */}
        <div className="flex items-center gap-0.5 px-1 border-l border-border">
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
      {selectedDrawing.type === 'fibonacci' && showFibLevels && (
        <div className="bg-bg-elevated border border-border rounded-lg shadow-xl p-2.5 w-56 space-y-1.5">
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
          <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
            {currentFibLevels.map((lvl, idx) => (
              <div
                key={lvl.level}
                className="flex items-center justify-between gap-2 px-1.5 py-1 rounded bg-bg-primary/70 border border-border/50"
              >
                <label className="flex items-center gap-2 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={lvl.enabled}
                    onChange={(e) => updateFibLevel(idx, { enabled: e.target.checked })}
                    className="accent-accent w-3.5 h-3.5 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-text-primary tabular-nums">
                    {lvl.level}
                  </span>
                </label>
                <input
                  type="color"
                  value={lvl.color.startsWith('#') ? lvl.color : '#787b86'}
                  onChange={(e) => updateFibLevel(idx, { color: e.target.value })}
                  className="w-5 h-5 rounded border border-border bg-transparent cursor-pointer"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
