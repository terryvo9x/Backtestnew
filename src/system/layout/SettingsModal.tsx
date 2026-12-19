import React, { useEffect } from 'react';
import { useChartStore, getDefaultTheme } from '../store/chartStore';
import { useThemeStore } from '../store/themeStore';
import { X, RotateCcw } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const { customColors, setTheme, resetTheme } = useChartStore();
  const { isDarkMode } = useThemeStore();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const theme = { ...getDefaultTheme(isDarkMode), ...customColors };
  const hasCustomizations = Object.keys(customColors).length > 0;

  const colorFields: Array<{ key: keyof typeof theme; label: string }> = [
    { key: 'bullColor', label: 'Nến tăng' },
    { key: 'bearColor', label: 'Nến giảm' },
    { key: 'backgroundColor', label: 'Nền biểu đồ' },
    { key: 'gridColor', label: 'Đường lưới' },
    { key: 'textColor', label: 'Chữ & trục giá' },
  ];

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-bg-secondary rounded-lg border border-border shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">Cài đặt biểu đồ</h3>
          <button
            onClick={onClose}
            className="tv-button w-7 h-7"
            title="Đóng (Esc)"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
              Màu sắc ({isDarkMode ? 'Tối' : 'Sáng'})
            </h4>
            {hasCustomizations && (
              <button
                onClick={resetTheme}
                className="text-[11px] text-accent hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={12} />
                <span>Khôi phục mặc định</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {colorFields.map(({ key, label }) => (
              <label
                key={key}
                className="flex items-center justify-between px-3 py-2 rounded border border-border bg-bg-primary hover:border-accent/50 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs text-text-primary font-medium">{label}</div>
                  <div className="text-[10px] font-mono text-text-secondary uppercase tabular-nums">
                    {theme[key]}
                  </div>
                </div>
                <input
                  type="color"
                  value={theme[key]}
                  onChange={(e) => setTheme({ [key]: e.target.value })}
                  className="w-7 h-7 rounded border border-border bg-transparent cursor-pointer shrink-0"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="px-4 py-3 bg-bg-primary border-t border-border flex items-center justify-end gap-2">
          <button
            onClick={resetTheme}
            disabled={!hasCustomizations}
            className="px-3 py-1.5 rounded border border-border text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-bg-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            Mặc định
          </button>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded text-xs font-semibold transition-colors cursor-pointer"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
};
