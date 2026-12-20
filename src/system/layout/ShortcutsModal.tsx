import React, { useEffect } from 'react';
import { X, Keyboard } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  label: string;
}

const TIMEFRAME_SHORTCUTS: ShortcutItem[] = [
  { keys: ['1'], label: 'Khung 1m' },
  { keys: ['2'], label: 'Khung 5m' },
  { keys: ['3'], label: 'Khung 15m' },
  { keys: ['4'], label: 'Khung 1h' },
  { keys: ['5'], label: 'Khung 4h' },
  { keys: ['6'], label: 'Khung D' },
  { keys: ['7'], label: 'Khung W' },
  { keys: ['8'], label: 'Khung M' },
];

const DRAWING_SHORTCUTS: ShortcutItem[] = [
  { keys: ['Z'], label: 'Vẽ vùng giá (hình chữ nhật)' },
  { keys: ['B'], label: 'Vị thế Long (R:R)' },
  { keys: ['S'], label: 'Vị thế Short (R:R)' },
  { keys: ['F'], label: 'Fibonacci thoái lui' },
  { keys: ['Esc'], label: 'Về con trỏ / bỏ chọn' },
  { keys: ['Delete'], label: 'Xóa nét vẽ đang chọn' },
  { keys: ['Shift'], label: 'Hít giá OHLC khi vẽ' },
];

const REPLAY_SHORTCUTS: ShortcutItem[] = [
  { keys: ['Space'], label: 'Chạy / tạm dừng nến' },
  { keys: ['→'], label: 'Tiến 1 nến' },
  { keys: ['←'], label: 'Lùi 1 nến' },
  { keys: ['R'], label: 'Bài tập ngẫu nhiên mới' },
  { keys: ['?'], label: 'Mở bảng phím tắt' },
];

const ShortcutRow: React.FC<{ item: ShortcutItem }> = ({ item }) => (
  <div className="flex items-center justify-between gap-3 py-1.5 px-2 rounded hover:bg-bg-primary/70 transition-colors">
    <span className="text-xs text-text-primary">{item.label}</span>
    <div className="flex items-center gap-1 shrink-0">
      {item.keys.map((k) => (
        <kbd
          key={k}
          className="min-w-[26px] h-6 px-1.5 flex items-center justify-center rounded bg-bg-primary border border-border shadow-xs font-mono text-[11px] font-semibold text-text-primary"
        >
          {k}
        </kbd>
      ))}
    </div>
  </div>
);

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-bg-secondary border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-border bg-bg-primary flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-accent/12 text-accent flex items-center justify-center">
              <Keyboard size={15} />
            </div>
            <h3 className="text-sm font-semibold text-text-primary">Phím tắt nhanh</h3>
          </div>
          <button onClick={onClose} className="tv-button w-7 h-7" title="Đóng (Esc)">
            <X size={16} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* Timeframes */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary px-2">
              Chuyển khung thời gian
            </h4>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
              {TIMEFRAME_SHORTCUTS.map((item) => (
                <ShortcutRow key={item.label} item={item} />
              ))}
            </div>
          </div>

          <div className="h-px bg-border" />

          {/* Drawing Tools */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary px-2">
              Công cụ vẽ
            </h4>
            <div className="space-y-0.5">
              {DRAWING_SHORTCUTS.map((item) => (
                <ShortcutRow key={item.label} item={item} />
              ))}
            </div>
          </div>

          <div className="h-px bg-border" />

          {/* Replay */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary px-2">
              Điều khiển Replay
            </h4>
            <div className="space-y-0.5">
              {REPLAY_SHORTCUTS.map((item) => (
                <ShortcutRow key={item.label} item={item} />
              ))}
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 border-t border-border bg-bg-primary flex items-center justify-between text-[11px] text-text-secondary">
          <span>Nhấn ? bất kỳ lúc nào để mở/đóng bảng này</span>
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 bg-bg-secondary hover:bg-bg-elevated border border-border text-text-primary rounded-md font-semibold text-xs cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
