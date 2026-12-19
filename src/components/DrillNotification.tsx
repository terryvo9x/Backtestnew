import React, { useEffect, useState } from 'react';
import { useDatasetStore } from '../system/store/datasetStore';
import { useReplayStore } from '../system/store/replayStore';
import { Sparkles, Play, Shuffle, X } from 'lucide-react';

export const DrillNotification: React.FC = () => {
  const { lastDrillInfo, startRandomDrill } = useDatasetStore();
  const { isPlaying, setIsPlaying } = useReplayStore();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!lastDrillInfo) return;
    setVisible(true);
    const timer = setTimeout(() => {
      setVisible(false);
    }, 6000);
    return () => clearTimeout(timer);
  }, [lastDrillInfo]);

  if (!visible || !lastDrillInfo) return null;

  return (
    <div className="fixed top-12 left-1/2 -translate-x-1/2 z-[120] pointer-events-auto w-[calc(100%-16px)] max-w-md">
      <div className="bg-bg-elevated border border-border shadow-xl rounded-lg px-3 py-2 flex items-center gap-2.5 text-text-primary">
        <div className="w-7 h-7 rounded-md bg-accent/12 text-accent flex items-center justify-center shrink-0">
          <Sparkles size={14} />
        </div>

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-text-primary">Bài tập ngẫu nhiên</span>
            <span className="font-mono font-semibold text-accent">{lastDrillInfo.symbol}</span>
          </div>
          <p className="text-[11px] text-text-secondary leading-tight mt-0.5 tabular-nums">
            ~{lastDrillInfo.h1ContextCount} nến H1 bối cảnh · {lastDrillInfo.startDate}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-1">
          {!isPlaying && (
            <button
              onClick={() => {
                setIsPlaying(true);
                setVisible(false);
              }}
              className="px-2.5 py-1 bg-accent hover:bg-accent-hover text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              title="Bắt đầu chạy nến"
            >
              <Play size={11} fill="currentColor" />
              <span>Play</span>
            </button>
          )}

          <button
            onClick={() => startRandomDrill()}
            className="tv-button w-7 h-7"
            title="Đổi bài tập khác (R)"
          >
            <Shuffle size={13} />
          </button>

          <button
            onClick={() => setVisible(false)}
            className="tv-button w-7 h-7"
            title="Đóng"
          >
            <X size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
