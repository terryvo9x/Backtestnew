import React, { useEffect, useRef, useState } from 'react';
import { useDatasetStore } from '../store/datasetStore';
import {
  X,
  Upload,
  Database,
  Check,
  Trash2,
  Shuffle,
  Sparkles,
  AlertCircle,
  Layers,
  FolderPlus,
} from 'lucide-react';

function formatUTCDateShort(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${day}/${m}/${y}`;
}

export const DatasetModal: React.FC = () => {
  const {
    datasets,
    activeDatasetId,
    selectDataset,
    removeDataset,
    clearAllDatasets,
    importCSVFiles,
    isDatasetModalOpen,
    setIsDatasetModalOpen,
    randomizeSymbolOnDrill,
    setRandomizeSymbolOnDrill,
    startRandomDrill,
  } = useDatasetStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ count: number; errors: string[] } | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    if (!isDatasetModalOpen) {
      setConfirmClearAll(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDatasetModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDatasetModalOpen, setIsDatasetModalOpen]);

  if (!isDatasetModalOpen) return null;

  const handleFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);
    setUploadStatus(null);
    try {
      const res = await importCSVFiles(files);
      setUploadStatus({ count: res.addedCount, errors: res.errors });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleStartDrillNow = () => {
    if (datasets.length === 0) {
      fileInputRef.current?.click();
      return;
    }
    startRandomDrill();
    setIsDatasetModalOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      onClick={() => setIsDatasetModalOpen(false)}
    >
      <div
        className="w-full max-w-2xl bg-bg-secondary border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between bg-bg-primary">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-accent/10 border border-accent/25 flex items-center justify-center text-accent">
              <Database size={16} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                Quản lý dữ liệu CSV & Cặp tiền
              </h3>
              <p className="text-[11px] text-text-secondary">
                Nạp file CSV từ máy để replay và luyện tập bài tập ngẫu nhiên ~200 nến H1
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsDatasetModalOpen(false)}
            className="tv-button w-7 h-7"
            title="Đóng (Esc)"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Random Drill Box */}
          <div className="p-4 rounded-lg bg-accent/8 border border-accent/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-accent font-semibold text-xs">
                <Sparkles size={14} />
                <span>Luyện tập ngẫu nhiên</span>
              </div>
              <p className="text-[11px] text-text-secondary leading-relaxed">
                Chọn ngẫu nhiên một thời điểm với{' '}
                <strong className="text-text-primary">~200 nến H1 bối cảnh</strong>, tạm dừng sẵn để
                anh phân tích rồi bấm Play.
              </p>
              {datasets.length > 1 && (
                <label className="flex items-center gap-2 text-[11px] text-text-primary pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={randomizeSymbolOnDrill}
                    onChange={(e) => setRandomizeSymbolOnDrill(e.target.checked)}
                    className="rounded border-border accent-accent cursor-pointer"
                  />
                  <span>Ngẫu nhiên chọn cặp tiền khác nhau mỗi bài</span>
                </label>
              )}
            </div>
            <button
              onClick={handleStartDrillNow}
              disabled={datasets.length === 0}
              className="px-3.5 py-2 bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              <Shuffle size={14} />
              <span>Bài tập mới</span>
            </button>
          </div>

          {/* Upload CSV */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                <Upload size={12} />
                <span>Nạp file CSV (MT4, MT5, TradingView, Binance...)</span>
              </span>
              <span className="text-[10px] text-text-secondary">Chọn nhiều file cùng lúc</span>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              className={`border border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-accent bg-accent/10'
                  : 'border-border hover:border-accent/60 hover:bg-bg-primary'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".csv,.txt"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="flex flex-col items-center gap-1.5">
                <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center text-accent">
                  <Upload size={18} />
                </div>
                <div className="text-xs font-semibold text-text-primary">
                  {isUploading
                    ? 'Đang xử lý file CSV...'
                    : 'Kéo thả hoặc nhấn vào đây để chọn file CSV'}
                </div>
                <p className="text-[10px] text-text-secondary max-w-sm">
                  Tự nhận diện cột Date/Time gộp hoặc tách riêng, khung M1, M5, M15, H1, D1...
                </p>
              </div>
            </div>

            {uploadStatus && (
              <div className="p-2.5 rounded-md bg-bg-primary border border-border text-[11px] space-y-1">
                {uploadStatus.count > 0 && (
                  <div className="text-bull font-medium flex items-center gap-1.5">
                    <Check size={13} />
                    <span>Đã nạp thành công {uploadStatus.count} file CSV.</span>
                  </div>
                )}
                {uploadStatus.errors.map((err, i) => (
                  <div key={i} className="text-bear flex items-center gap-1.5">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{err}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Dataset List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                <Layers size={12} />
                <span>Danh sách đã nạp ({datasets.length})</span>
              </span>

              {datasets.length > 0 &&
                (confirmClearAll ? (
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-text-secondary">Xóa hết?</span>
                    <button
                      onClick={() => {
                        clearAllDatasets();
                        setConfirmClearAll(false);
                      }}
                      className="text-bear font-semibold hover:underline cursor-pointer"
                    >
                      Xác nhận
                    </button>
                    <button
                      onClick={() => setConfirmClearAll(false)}
                      className="text-text-secondary hover:text-text-primary cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmClearAll(true)}
                    className="text-[11px] text-bear/90 hover:text-bear flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={11} />
                    <span>Xóa tất cả</span>
                  </button>
                ))}
            </div>

            {datasets.length === 0 ? (
              <div className="p-8 border border-dashed border-border rounded-lg text-center flex flex-col items-center gap-1.5 bg-bg-primary/40">
                <FolderPlus size={26} className="text-text-secondary opacity-40" />
                <p className="text-xs font-semibold text-text-secondary">Chưa có file CSV nào</p>
                <p className="text-[10px] text-text-secondary opacity-75 max-w-xs">
                  Tải file CSV của anh lên ở ô phía trên để bắt đầu luyện tập.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
                {datasets.map((ds) => {
                  const isActive = ds.id === activeDatasetId;
                  const minutes = ds.baseMinutes || 1;
                  const h1Count = Math.floor((ds.candles.length * minutes) / 60);
                  const firstDate = formatUTCDateShort(ds.candles[0]?.time);
                  const lastDate = formatUTCDateShort(ds.candles[ds.candles.length - 1]?.time);

                  return (
                    <div
                      key={ds.id}
                      onClick={() => {
                        selectDataset(ds.id);
                        setIsDatasetModalOpen(false);
                      }}
                      className={`p-3 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 group ${
                        isActive
                          ? 'bg-accent/10 border-accent text-text-primary'
                          : 'bg-bg-primary border-border hover:border-accent/50 text-text-primary'
                      }`}
                    >
                      <div className="space-y-0.5 flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-xs font-mono tracking-tight">
                            {ds.symbol}
                          </span>
                          <span className="text-[10px] text-text-secondary font-mono">
                            {ds.baseTimeframe || '1m'}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-semibold text-accent">• Đang mở</span>
                          )}
                        </div>
                        <div className="text-[10px] text-text-secondary truncate">{ds.name}</div>
                        <div className="text-[10px] font-mono text-text-secondary tabular-nums">
                          {ds.candles.length.toLocaleString()} nến (~{h1Count} H1)
                          {firstDate && lastDate ? ` · ${firstDate}–${lastDate}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeDataset(ds.id);
                          }}
                          className="p-1.5 rounded text-text-secondary hover:text-bear hover:bg-bear/10 transition-colors cursor-pointer"
                          title="Xóa file CSV này"
                        >
                          <Trash2 size={13} />
                        </button>
                        <div
                          className={`w-4 h-4 rounded-full flex items-center justify-center border ${
                            isActive
                              ? 'bg-accent border-accent text-white'
                              : 'border-border group-hover:border-accent/50'
                          }`}
                        >
                          {isActive && <Check size={10} strokeWidth={3} />}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border bg-bg-primary flex items-center justify-between text-xs">
          <span className="text-[11px] text-text-secondary">
            Nhấn{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-bg-secondary border border-border font-mono text-[10px] text-text-primary">
              R
            </kbd>{' '}
            để đổi bài tập ngẫu nhiên bất kỳ lúc nào
          </span>
          <button
            onClick={() => setIsDatasetModalOpen(false)}
            className="px-3.5 py-1.5 bg-bg-secondary hover:bg-bg-elevated text-text-primary border border-border rounded-md font-semibold text-xs transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
