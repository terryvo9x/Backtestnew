import React, { useEffect } from 'react';
import { useChartStore } from '../store/chartStore';
import { X, Check } from 'lucide-react';

interface IndicatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const IndicatorModal: React.FC<IndicatorModalProps> = ({ isOpen, onClose }) => {
  const { showEMA, setShowEMA } = useChartStore();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-bg-secondary rounded-xl border border-border shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">Chỉ báo kỹ thuật</h3>
          <button onClick={onClose} className="tv-button w-7 h-7">
            <X size={16} />
          </button>
        </div>

        <div className="p-2">
          <button
            onClick={() => setShowEMA(!showEMA)}
            className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-bg-elevated rounded-lg transition-colors text-left"
          >
            <div>
              <div className={`text-xs font-semibold ${showEMA ? 'text-accent' : 'text-text-primary'}`}>
                EMA 20
              </div>
              <div className="text-[11px] text-text-secondary">
                Đường trung bình động hàm mũ 20 kỳ
              </div>
            </div>
            {showEMA && <Check size={15} className="text-accent shrink-0" />}
          </button>
        </div>

        <div className="px-4 py-3 bg-bg-primary border-t border-border flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-semibold transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
