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

export const LeftToolbar: React.FC = () => {
  const { showEMA, setShowEMA, activeTool, setActiveTool, clearDrawings, drawings } =
    useChartStore();
  const { setIsDatasetModalOpen } = useDatasetStore();

  const tools: { icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; label: string; type: DrawingType }[] = [
    { icon: MousePointer2, label: 'Con trỏ (Esc)', type: 'cursor' },
    { icon: TrendingUp, label: 'Đường xu hướng', type: 'trendline' },
    { icon: Minus, label: 'Đường ngang', type: 'hline' },
    { icon: Hash, label: 'Fibonacci thoái lui', type: 'fibonacci' },
    { icon: Square, label: 'Hình chữ nhật / Vùng giá', type: 'rectangle' },
    { icon: Ruler, label: 'Thước đo', type: 'measure' },
    { icon: ArrowUpCircle, label: 'Vị thế Long (RR)', type: 'long' },
    { icon: ArrowDownCircle, label: 'Vị thế Short (RR)', type: 'short' },
    { icon: Type, label: 'Văn bản', type: 'text' },
    { icon: MessageSquare, label: 'Chú thích', type: 'callout' },
  ];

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
          onClick={() => setActiveTool(tool.type)}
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
