import { useEffect } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { TopBar } from './system/layout/TopBar';
import { LeftToolbar } from './system/layout/LeftToolbar';
import { RightPanel } from './system/layout/RightPanel';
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
import { getStepCount } from './data/timeframeUtils';
import { Check, AlertCircle, Info, X } from 'lucide-react';

export default function App() {
  const { isPlaying, nextStep, speed, baseMinutes, candles } = useReplayStore();
  const { timeframe, toast, clearToast, showToast } = useChartStore();
  const { isDarkMode } = useThemeStore();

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

  // Auto-dismiss toast notifications
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => clearToast(), 3500);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  // Correct step count respecting CSV base resolution (fixes M15/H1 jumping 60x too far)
  const stepSize = getStepCount(timeframe, baseMinutes);

  // Replay timer using setTimeout/interval ONLY when actually playing (zero idle rAF loop!)
  useEffect(() => {
    if (!isPlaying) return;
    // Speed 1..100 maps smoothly from ~1.5 candles/sec down to ~30 candles/sec
    const msPerStep = Math.max(33, Math.round(1000 / Math.max(1, speed * 0.65)));
    const timer = window.setInterval(() => {
      nextStep(stepSize);
    }, msPerStep);
    return () => window.clearInterval(timer);
  }, [isPlaying, nextStep, speed, stepSize]);

  // Global hotkeys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      const replay = useReplayStore.getState();
      const datasetState = useDatasetStore.getState();
      const activeDs = datasetState.datasets.find((d) => d.id === datasetState.activeDatasetId);
      const symbol = activeDs?.symbol || 'CUSTOM';
      const currentCandle = replay.candles[replay.currentIndex];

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
        case 'KeyB':
          if (currentCandle) {
            useTradeStore.getState().openPosition({
              symbol,
              type: 'BUY',
              mode: 'MARKET',
              entryPrice: currentCandle.close,
              entryTime: currentCandle.time,
              size: replay.tradeAmount,
            });
            showToast(`Khớp BUY Market @ ${currentCandle.close}`, 'success');
          }
          break;
        case 'KeyS':
          if (currentCandle) {
            useTradeStore.getState().openPosition({
              symbol,
              type: 'SELL',
              mode: 'MARKET',
              entryPrice: currentCandle.close,
              entryTime: currentCandle.time,
              size: replay.tradeAmount,
            });
            showToast(`Khớp SELL Market @ ${currentCandle.close}`, 'success');
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stepSize, showToast]);

  return (
    <div className="flex flex-col h-screen bg-bg-primary text-text-primary overflow-hidden font-sans">
      <TopBar />
      <div className="flex flex-1 overflow-hidden">
        <LeftToolbar />
        <div className="flex-1 flex overflow-hidden min-w-0">
          <PanelGroup direction="horizontal">
            <Panel defaultSize={80} minSize={35}>
              <PanelGroup direction="vertical">
                <Panel defaultSize={74} minSize={25}>
                  <div className="w-full h-full relative bg-bg-primary overflow-hidden">
                    <Chart />
                    <ReplayBar />
                    <DrillNotification />
                  </div>
                </Panel>
                <PanelResizeHandle className="h-[3px] bg-border hover:bg-accent transition-colors cursor-row-resize" />
                <Panel defaultSize={26} minSize={10}>
                  <BottomPanel />
                </Panel>
              </PanelGroup>
            </Panel>
            <PanelResizeHandle className="w-[3px] bg-border hover:bg-accent transition-colors cursor-col-resize" />
            <Panel defaultSize={20} minSize={0} collapsible>
              <RightPanel />
            </Panel>
          </PanelGroup>
        </div>
      </div>

      <DatasetModal />

      {/* Global in-app toast notification (replaces native alert) */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-[300] max-w-sm">
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-bg-secondary border border-border shadow-xl text-xs text-text-primary">
            {toast.type === 'success' && <Check size={14} className="text-bull shrink-0" />}
            {toast.type === 'error' && <AlertCircle size={14} className="text-bear shrink-0" />}
            {(!toast.type || toast.type === 'info') && <Info size={14} className="text-accent shrink-0" />}
            <span className="truncate">{toast.message}</span>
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
