import { useEffect, useState } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { TopBar } from './system/layout/TopBar';
import { LeftToolbar } from './system/layout/LeftToolbar';
import { BottomPanel } from './system/layout/BottomPanel';
import { Chart } from './chart/Chart';
import { ReplayBar } from './system/layout/ReplayBar';
import { DatasetModal } from './system/layout/DatasetModal';
import { DrillNotification } from './components/DrillNotification';
import { useReplayStore } from './system/store/replayStore';
import { useChartStore } from './system/store/chartStore';
import { useTradeStore } from './system/store/tradeStore';
import { useThemeStore } from './system/store/themeStore';
import { useDatasetStore } from './system/store/datasetStore';
import { TIMEFRAMES, getStepCount } from './data/timeframeUtils';
import {
  Check,
  AlertCircle,
  Info,
  X,
  CandlestickChart,
  Pencil,
  History,
  Database,
} from 'lucide-react';

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isMobile;
}

export default function App() {
  const { isPlaying, nextStep, speed, baseMinutes, candles } = useReplayStore();
  const { timeframe, setTimeframe, toast, clearToast, activeTool, setActiveTool } = useChartStore();
  const { positions } = useTradeStore();
  const { isDarkMode } = useThemeStore();
  const { setIsDatasetModalOpen } = useDatasetStore();
  const isMobile = useIsMobile();

  const [showJournalSheet, setShowJournalSheet] = useState(false);
  const [showMobileTools, setShowMobileTools] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  // Initial load: populate chart if active dataset exists
  useEffect(() => {
    if (candles.length === 0) {
      const { activeDatasetId, selectDataset } = useDatasetStore.getState();
      if (activeDatasetId) {
        selectDataset(activeDatasetId);
      }
    }
  }, [candles.length]);

  // Reset mobile overlays when switching back to desktop width
  useEffect(() => {
    if (!isMobile) {
      setShowJournalSheet(false);
      setShowMobileTools(false);
    }
  }, [isMobile]);

  // Auto-dismiss toast notifications
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => clearToast(), 3500);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  // Correct step count respecting CSV base resolution
  const stepSize = getStepCount(timeframe, baseMinutes);

  // Replay timer active ONLY while playing (zero idle rAF loop)
  useEffect(() => {
    if (!isPlaying) return;
    const msPerStep = Math.max(33, Math.round(1000 / Math.max(1, speed * 0.65)));
    const timer = window.setInterval(() => {
      nextStep(stepSize);
    }, msPerStep);
    return () => window.clearInterval(timer);
  }, [isPlaying, nextStep, speed, stepSize]);

  // Global hotkeys (ignore Ctrl/Meta/Alt combos so browser shortcuts keep working)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      ) {
        return;
      }

      const replay = useReplayStore.getState();
      const datasetState = useDatasetStore.getState();

      if (e.key >= '1' && e.key <= '8') {
        const tf = TIMEFRAMES[Number(e.key) - 1];
        if (tf) {
          e.preventDefault();
          setTimeframe(tf);
        }
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('toggle-shortcuts-modal'));
        return;
      }

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          if (replay.candles.length > 0) {
            replay.setIsPlaying(!replay.isPlaying);
          }
          break;
        case 'ArrowRight':
          e.preventDefault();
          replay.nextStep(stepSize);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          replay.prevStep(stepSize);
          break;
        case 'KeyR':
          e.preventDefault();
          datasetState.startRandomDrill();
          break;
        case 'KeyZ':
          e.preventDefault();
          setActiveTool('rectangle');
          break;
        case 'KeyB':
          e.preventDefault();
          setActiveTool('long');
          break;
        case 'KeyS':
          e.preventDefault();
          setActiveTool('short');
          break;
        case 'KeyF':
          e.preventDefault();
          setActiveTool('fibonacci');
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stepSize, setActiveTool, setTimeframe]);

  return (
    <div className="flex flex-col h-[100dvh] bg-bg-primary text-text-primary overflow-hidden font-sans">
      <TopBar />

      {isMobile ? (
        /* Mobile TradingView-like layout: 1-tap TF strip + full-width chart + bottom nav */
        <div className="flex-1 flex flex-col overflow-hidden relative min-h-0">
          {/* 1-tap scrollable timeframe bar for effortless mobile TF switching */}
          <div className="w-full h-9 border-b border-border bg-bg-primary px-2 flex items-center gap-1 overflow-x-auto select-none shrink-0 z-[65]">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`h-7 min-w-[40px] px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === tf
                    ? 'bg-accent text-white'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-elevated'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Expandable horizontal drawing toolbar */}
          {showMobileTools && (
            <LeftToolbar
              variant="mobile"
              onToolSelected={() => {
                setShowJournalSheet(false);
              }}
            />
          )}

          {/* Full-screen Chart */}
          <div className="flex-1 relative bg-bg-primary overflow-hidden min-h-0">
            <Chart />
            <ReplayBar />
            <DrillNotification />
          </div>

          {/* Mobile Bottom Sheet Overlay for Journal & Account Summary */}
          {showJournalSheet && (
            <div
              className="absolute inset-0 z-[80] bg-black/45 flex flex-col justify-end"
              onClick={() => setShowJournalSheet(false)}
            >
              <div
                className="bg-bg-primary border-t border-border rounded-t-xl shadow-2xl h-[68dvh] max-h-[560px] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="border-b border-border bg-bg-secondary shrink-0">
                  <div className="flex justify-center pt-1.5">
                    <span className="w-9 h-1 rounded-full bg-border" />
                  </div>
                  <div className="flex items-center justify-between px-3 py-1.5">
                    <span className="text-xs font-semibold text-text-primary">
                      Nhật ký & Lệnh mở
                    </span>
                    <button
                      onClick={() => setShowJournalSheet(false)}
                      className="tv-button w-8 h-8"
                      aria-label="Đóng"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-hidden min-h-0">
                  <BottomPanel />
                </div>
              </div>
            </div>
          )}

          {/* Clean 4-tab Mobile Bottom Navigation Bar */}
          <nav className="shrink-0 bg-bg-primary border-t border-border flex items-center justify-around px-1 pt-1 pb-[max(4px,env(safe-area-inset-bottom))] z-[90] select-none">
            <button
              onClick={() => setShowJournalSheet(false)}
              className={`flex-1 flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-medium gap-0.5 transition-colors ${
                !showJournalSheet ? 'text-accent' : 'text-text-secondary'
              }`}
            >
              <CandlestickChart size={18} />
              <span>Biểu đồ</span>
            </button>

            <button
              onClick={() => {
                setShowJournalSheet(false);
                setShowMobileTools((v) => !v);
              }}
              className={`relative flex-1 flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-medium gap-0.5 transition-colors ${
                showMobileTools || activeTool !== 'cursor' ? 'text-accent' : 'text-text-secondary'
              }`}
            >
              <Pencil size={18} />
              <span>Vẽ</span>
              {activeTool !== 'cursor' && (
                <span className="absolute top-1 right-[28%] w-1.5 h-1.5 rounded-full bg-accent" />
              )}
            </button>

            <button
              onClick={() => setShowJournalSheet((v) => !v)}
              className={`relative flex-1 flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-medium gap-0.5 transition-colors ${
                showJournalSheet ? 'text-accent' : 'text-text-secondary'
              }`}
            >
              <History size={18} />
              <span>Nhật ký</span>
              {positions.length > 0 && (
                <span className="absolute top-0.5 right-[24%] min-w-[14px] h-[14px] px-0.5 rounded-full bg-accent text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {positions.length}
                </span>
              )}
            </button>

            <button
              onClick={() => {
                setShowJournalSheet(false);
                setIsDatasetModalOpen(true);
              }}
              className="flex-1 flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-medium gap-0.5 text-text-secondary hover:text-text-primary transition-colors"
            >
              <Database size={18} />
              <span>Cặp tiền</span>
            </button>
          </nav>
        </div>
      ) : (
        /* Desktop full-width chart (RightPanel removed for maximum blank chart space) */
        <div className="flex flex-1 overflow-hidden min-h-0">
          <LeftToolbar />
          <div className="flex-1 flex overflow-hidden min-w-0">
            <PanelGroup direction="vertical">
              <Panel defaultSize={76} minSize={30}>
                <div className="w-full h-full relative bg-bg-primary overflow-hidden">
                  <Chart />
                  <ReplayBar />
                  <DrillNotification />
                </div>
              </Panel>
              <PanelResizeHandle className="h-[3px] bg-border hover:bg-accent transition-colors cursor-row-resize" />
              <Panel defaultSize={24} minSize={8}>
                <BottomPanel />
              </Panel>
            </PanelGroup>
          </div>
        </div>
      )}

      <DatasetModal />

      {/* Global in-app toast notification */}
      {toast && (
        <div className="fixed bottom-16 md:bottom-4 right-3 md:right-4 left-3 md:left-auto z-[300] flex justify-center md:justify-end pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-bg-secondary border border-border shadow-xl text-xs text-text-primary max-w-sm w-full md:w-auto">
            {toast.type === 'success' && <Check size={14} className="text-bull shrink-0" />}
            {toast.type === 'error' && <AlertCircle size={14} className="text-bear shrink-0" />}
            {(!toast.type || toast.type === 'info') && (
              <Info size={14} className="text-accent shrink-0" />
            )}
            <span className="truncate flex-1">{toast.message}</span>
            <button
              onClick={clearToast}
              className="ml-1 text-text-secondary hover:text-text-primary shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
