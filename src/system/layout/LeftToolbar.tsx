import React from 'react';
import {
  MousePointer2,
  TrendingUp,
  Square,
  Type,
  Hash,
  Layers,
  Search,
  ArrowUpCircle,
  ArrowDownCircle,
  Trash2,
  MessageSquare,
  Minus,
  Ruler,
} from 'lucide-react';
import { useChartStore, DrawingType } from '../store/chartStore';
import { useDatasetStore } from '../store/datasetStore';

interface LeftToolbarProps {
  variant?: 'desktop' | 'mobile';
  onToolSelected?: () => void;
}

export const LeftToolbar: React.FC<LeftToolbarProps> = ({
  variant = 'desktop',
  onToolSelected,
}) => {
  const { showEMA, setShowEMA, activeTool, setActiveTool, clearDrawings, drawings } =
    useChartStore();
  const { setIsDatasetModalOpen } = useDatasetStore();

  const tools: {
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    label: string;
    shortLabel: string;
    type: DrawingType;
  }[] = [
    { icon: MousePointer2, label: 'Con trỏ (Esc)', shortLabel: 'Chọn', type: 'cursor' },
    { icon: TrendingUp, label: 'Đường xu hướng', shortLabel: 'Trend', type: 'trendline' },
    { icon: Minus, label: 'Đường ngang', shortLabel: 'Ngang', type: 'hline' },
    { icon: Hash, label: 'Fibonacci thoái lui (F)', shortLabel: 'Fib', type: 'fibonacci' },
    { icon: Square, label: 'Vùng giá / Hình chữ nhật (Z)', shortLabel: 'Vùng', type: 'rectangle' },
    { icon: Ruler, label: 'Thước đo', shortLabel: 'Đo', type: 'measure' },
    { icon: ArrowUpCircle, label: 'Vị thế Long (B)', shortLabel: 'Long', type: 'long' },
    { icon: ArrowDownCircle, label: 'Vị thế Short (S)', shortLabel: 'Short', type: 'short' },
    { icon: Type, label: 'Văn bản', shortLabel: 'Chữ', type: 'text' },
    { icon: MessageSquare, label: 'Chú thích', shortLabel: 'Note', type: 'callout' },
  ];

  const handleSelect = (type: DrawingType) => {
    setActiveTool(type);
    onToolSelected?.();
  };

  if (variant === 'mobile') {
    return (
      <div className="w-full border-b border-border bg-bg-secondary px-2 py-1.5 flex items-center gap-1 overflow-x-auto select-none shrink-0 z-[60]">
        {tools.map((tool) => (
          <button
            key={tool.type}
            onClick={() => handleSelect(tool.type)}
            className={`px-2.5 h-9 rounded-md flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTool === tool.type
                ? 'bg-accent text-white font-semibold'
                : 'bg-bg-primary text-text-secondary border border-border'
            }`}
          >
            <tool.icon size={15} strokeWidth={activeTool === tool.type ? 2.2 : 1.75} />
            <span>{tool.shortLabel}</span>
          </button>
        ))}

        <button
          onClick={() => setShowEMA(!showEMA)}
          className={`px-2.5 h-9 rounded-md flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
            showEMA
              ? 'bg-accent/15 text-accent border border-accent/40'
              : 'bg-bg-primary text-text-secondary border border-border'
          }`}
        >
          <Layers size={15} />
          <span>EMA</span>
        </button>

        <button
          onClick={clearDrawings}
          disabled={drawings.length === 0}
          className="px-2.5 h-9 rounded-md flex items-center gap-1 text-[11px] font-medium text-bear bg-bg-primary border border-border whitespace-nowrap shrink-0 disabled:opacity-35"
        >
          <Trash2 size={15} />
          <span>Xóa</span>
        </button>
      </div>
    );
  }

  return (
    <aside className="w-[46px] border-r border-border bg-bg-primary flex flex-col items-center py-2 gap-1 select-none z-50 shrink-0">
      <button
        onClick={() => setIsDatasetModalOpen(true)}
        title="Chọn / Nạp file CSV"
        className="tv-button w-8 h-8"
      >
        <Search size={16} />
      </button>

      <div className="h-px w-6 bg-border my-1" />

      {tools.map((tool) => (
        <button
          key={tool.type}
          title={tool.label}
          onClick={() => handleSelect(tool.type)}
          className={`w-8 h-8 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
            activeTool === tool.type
              ? 'bg-accent/15 text-accent'
              : 'text-text-secondary hover:text-text-primary hover:bg-bg-elevated'
          }`}
        >
          <tool.icon size={17} strokeWidth={activeTool === tool.type ? 2.2 : 1.75} />
        </button>
      ))}

      <div className="h-px w-6 bg-border my-1" />

      <button
        onClick={() => setShowEMA(!showEMA)}
        title={showEMA ? 'Ẩn đường EMA 20' : 'Hiện đường EMA 20'}
        className={`w-8 h-8 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
          showEMA
            ? 'bg-accent/15 text-accent'
            : 'text-text-secondary hover:text-text-primary hover:bg-bg-elevated'
        }`}
      >
        <Layers size={17} strokeWidth={1.75} />
      </button>

      <button
        onClick={clearDrawings}
        disabled={drawings.length === 0}
        title="Xóa tất cả nét vẽ"
        className="tv-button w-8 h-8 mt-auto hover:text-bear hover:bg-bear/10 disabled:opacity-30 disabled:pointer-events-none"
      >
        <Trash2 size={16} strokeWidth={1.75} />
      </button>
    </aside>
  );
};
