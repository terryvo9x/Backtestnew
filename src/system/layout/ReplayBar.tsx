import React from 'react';
import { Play, Pause, SkipBack, SkipForward, RotateCcw, Shuffle } from 'lucide-react';
import { useReplayStore } from '../store/replayStore';
import { useChartStore } from '../store/chartStore';
import { useDatasetStore } from '../store/datasetStore';
import { getStepCount } from '../../data/timeframeUtils';

export const ReplayBar: React.FC = () => {
  const {
    isPlaying,
    setIsPlaying,
    nextStep,
    prevStep,
    speed,
    setSpeed,
    tradeAmount,
    setTradeAmount,
    baseMinutes,
    candles,
  } = useReplayStore();
  const { timeframe } = useChartStore();
  const { startRandomDrill } = useDatasetStore();

  const stepSize = getStepCount(timeframe, baseMinutes);
  const hasData = candles.length > 0;
  const candlesPerSec = (speed * 0.65).toFixed(speed < 10 ? 1 : 0);

  return (
    <div className="absolute bottom-9 left-1/2 -translate-x-1/2 z-40 bg-bg-secondary/95 backdrop-blur-md border border-border rounded-lg shadow-lg px-2.5 py-1.5 flex items-center gap-2 select-none max-w-[calc(100%-24px)]">
      {/* New Random Drill */}
      <button
        onClick={() => startRandomDrill()}
        className="flex items-center gap-1.5 px-2.5 py-1 bg-accent hover:bg-accent-hover text-white rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
        title="Làm mới bài tập ngẫu nhiên (~200 nến H1 bối cảnh) [Phím R]"
      >
        <Shuffle size={12} />
        <span>Bài tập mới</span>
      </button>

      <div className="h-4 w-px bg-border shrink-0" />

      {/* Risk Amount */}
      <label className="flex items-center gap-1 bg-bg-primary px-2 py-1 rounded-md border border-border text-[11px] shrink-0">
        <span className="text-text-secondary font-medium">Rủi ro</span>
        <span className="text-text-secondary font-mono">$</span>
        <input
          type="number"
          min={1}
          value={tradeAmount}
          onChange={(e) => setTradeAmount(Math.max(1, Number(e.target.value) || 1))}
          className="w-12 bg-transparent text-[11px] font-mono tabular-nums font-semibold text-accent outline-none"
        />
      </label>

      {/* Speed Slider */}
      <div className="hidden sm:flex items-center gap-1.5 shrink-0" title="Tốc độ replay (nến/giây)">
        <input
          type="range"
          min="1"
          max="45"
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          className="w-16 accent-accent cursor-pointer"
        />
        <span className="text-[10px] font-mono tabular-nums text-text-secondary w-9 text-right">
          {candlesPerSec}/s
        </span>
      </div>

      <div className="h-4 w-px bg-border shrink-0" />

      {/* Step & Play Controls */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={() => prevStep(stepSize)}
          disabled={!hasData}
          className="tv-button w-7 h-7 disabled:opacity-35 disabled:pointer-events-none"
          title="Lùi 1 nến [Mũi tên trái]"
        >
          <SkipBack size={14} />
        </button>

        <button
          onClick={() => setIsPlaying(!isPlaying)}
          disabled={!hasData}
          className={`w-8 h-7 rounded-md flex items-center justify-center text-white transition-colors disabled:opacity-35 disabled:pointer-events-none ${
            isPlaying ? 'bg-bear hover:opacity-90' : 'bg-accent hover:bg-accent-hover'
          }`}
          title={isPlaying ? 'Tạm dừng [Space]' : 'Phát tiếp [Space]'}
        >
          {isPlaying ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
        </button>

        <button
          onClick={() => nextStep(stepSize)}
          disabled={!hasData}
          className="tv-button w-7 h-7 disabled:opacity-35 disabled:pointer-events-none"
          title="Tiến 1 nến [Mũi tên phải]"
        >
          <SkipForward size={14} />
        </button>

        <div className="h-4 w-px bg-border mx-0.5" />

        <button
          onClick={() => window.dispatchEvent(new CustomEvent('reset-chart-view'))}
          disabled={!hasData}
          className="tv-button w-7 h-7 disabled:opacity-35 disabled:pointer-events-none"
          title="Căn lại biểu đồ"
        >
          <RotateCcw size={13} />
        </button>
      </div>
    </div>
  );
};
