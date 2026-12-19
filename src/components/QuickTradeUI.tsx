import React from 'react';
import { Zap, Trash2 } from 'lucide-react';

interface QuickTradeUIProps {
  x: number;
  y: number;
  onQuickTrade: () => void;
  onDelete: () => void;
}

export const QuickTradeUI: React.FC<QuickTradeUIProps> = ({ x, y, onQuickTrade, onDelete }) => {
  return (
    <div 
      className="absolute z-20 flex gap-2 p-1.5 glass-dark rounded-lg shadow-2xl transition-all duration-200 scale-100 hover:scale-105"
      style={{ 
        transform: `translate3d(${x + 10}px, ${y - 45}px, 0)`,
        willChange: 'transform'
      }}
    >
      <button
        onClick={onQuickTrade}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-accent text-white text-[11px] font-bold rounded-md shadow-lg hover:bg-accent-hover transition-all active:scale-95 group"
        title="Quick Trade (B/S)"
      >
        <Zap size={12} className="group-hover:animate-pulse" />
        <span>QuickTrade</span>
      </button>
      <button
        onClick={onDelete}
        className="flex items-center justify-center w-8 h-8 bg-white/5 text-text-secondary hover:text-bear hover:bg-bear/10 rounded-md transition-all active:scale-95"
        title="Delete Drawing"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
};
