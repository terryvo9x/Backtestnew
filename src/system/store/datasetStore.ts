import { create } from 'zustand';
import { MarketDataset } from '../../data/defaultDatasets';
import { parseMarketCSV } from '../../data/csvParser';
import { useReplayStore } from './replayStore';
import { useChartStore } from './chartStore';
import { useTradeStore } from './tradeStore';
import { getBucketEndIndex, getPrevBucketEndIndex } from '../../data/timeframeUtils';

export interface DrillInfo {
  symbol: string;
  timestamp: number;
  h1ContextCount: number;
  startDate: string;
}

interface DatasetState {
  datasets: MarketDataset[];
  activeDatasetId: string;
  randomizeSymbolOnDrill: boolean;
  lastDrillInfo: DrillInfo | null;
  isDatasetModalOpen: boolean;

  setRandomizeSymbolOnDrill: (val: boolean) => void;
  setIsDatasetModalOpen: (open: boolean) => void;
  selectDataset: (id: string) => void;
  addDataset: (dataset: MarketDataset) => void;
  removeDataset: (id: string) => void;
  clearAllDatasets: () => void;
  importCSVFiles: (files: FileList | File[]) => Promise<{ addedCount: number; errors: string[] }>;
  startRandomDrill: (forceRandomSymbol?: boolean) => DrillInfo | null;
}

export const useDatasetStore = create<DatasetState>((set, get) => ({
  datasets: [],
  activeDatasetId: '',
  randomizeSymbolOnDrill: true,
  lastDrillInfo: null,
  isDatasetModalOpen: false,

  setRandomizeSymbolOnDrill: (val) => set({ randomizeSymbolOnDrill: val }),
  setIsDatasetModalOpen: (open) => set({ isDatasetModalOpen: open }),

  selectDataset: (id) => {
    const prevId = get().activeDatasetId;
    const dataset = get().datasets.find((d) => d.id === id);
    if (!dataset) {
      set({ activeDatasetId: '' });
      useReplayStore.getState().loadDataset([], 0, 1);
      return;
    }

    // Clear drawings & trades when switching to a different symbol/dataset
    // so old positions/PnL never bleed into a different instrument's price scale.
    if (prevId && prevId !== id) {
      useTradeStore.getState().resetTrades();
      useChartStore.getState().clearDrawings();
    }

    set({ activeDatasetId: id });
    const minutesPerCandle = dataset.baseMinutes || 1;
    const candlesPerH1 = Math.max(1, Math.round(60 / minutesPerCandle));
    const activeTf = useChartStore.getState().timeframe || '1h';
    const rawTargetIdx = Math.min(
      dataset.candles.length - 1,
      Math.max(50, 200 * candlesPerH1)
    );
    let targetIdx = getBucketEndIndex(dataset.candles, rawTargetIdx, activeTf, minutesPerCandle);
    if (targetIdx >= dataset.candles.length - 1 && dataset.candles.length > 1) {
      targetIdx = getPrevBucketEndIndex(dataset.candles, rawTargetIdx, activeTf, minutesPerCandle);
    }

    // Atomic load: single render, auto-paused, resets chart view via resetCounter
    useReplayStore.getState().loadDataset(dataset.candles, targetIdx, minutesPerCandle);
  },

  addDataset: (dataset) => {
    set((state) => ({
      datasets: [dataset, ...state.datasets.filter((d) => d.id !== dataset.id)],
    }));
    get().selectDataset(dataset.id);
  },

  removeDataset: (id) => {
    const remaining = get().datasets.filter((d) => d.id !== id);
    const wasActive = get().activeDatasetId === id;
    const nextActive = remaining.length > 0
      ? (wasActive ? remaining[0].id : get().activeDatasetId)
      : '';

    set({ datasets: remaining });

    if (nextActive) {
      if (wasActive) {
        get().selectDataset(nextActive);
      } else {
        set({ activeDatasetId: nextActive });
      }
    } else {
      set({ activeDatasetId: '', lastDrillInfo: null });
      useReplayStore.getState().loadDataset([], 0, 1);
      useTradeStore.getState().resetTrades();
      useChartStore.getState().clearDrawings();
    }
  },

  clearAllDatasets: () => {
    set({
      datasets: [],
      activeDatasetId: '',
      lastDrillInfo: null,
    });
    useReplayStore.getState().loadDataset([], 0, 1);
    useTradeStore.getState().resetTrades();
    useChartStore.getState().clearDrawings();
  },

  importCSVFiles: async (files) => {
    const fileList = Array.from(files);
    const newDatasets: MarketDataset[] = [];
    const errors: string[] = [];

    for (const file of fileList) {
      try {
        const text = await file.text();
        const cleanName = file.name.replace(/\.csv$/i, '');
        const symbolMatch = cleanName.match(/^([a-zA-Z]{3,8})/);
        const symbol = symbolMatch ? symbolMatch[1].toUpperCase() : cleanName.toUpperCase().slice(0, 8);

        const parseRes = parseMarketCSV(text, symbol);
        if (parseRes.candles.length === 0) {
          errors.push(`${file.name}: Không đọc được dữ liệu nến hợp lệ.`);
          continue;
        }

        newDatasets.push({
          id: `csv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          symbol,
          name: file.name,
          fileName: file.name,
          candles: parseRes.candles,
          baseTimeframe: parseRes.detectedTimeframe,
          baseMinutes: parseRes.detectedMinutes,
        });
      } catch (err) {
        errors.push(`${file.name}: Lỗi đọc file (${err instanceof Error ? err.message : 'Unknown'})`);
      }
    }

    if (newDatasets.length > 0) {
      set((state) => ({
        datasets: [...newDatasets, ...state.datasets],
      }));
      get().selectDataset(newDatasets[0].id);
      useChartStore.getState().showToast(
        `Đã nạp ${newDatasets.length} file CSV (${newDatasets.map((d) => d.symbol).join(', ')})`,
        'success'
      );
    } else if (errors.length > 0) {
      useChartStore.getState().showToast(errors[0], 'error');
    }

    return { addedCount: newDatasets.length, errors };
  },

  startRandomDrill: (forceRandomSymbol) => {
    const { datasets, activeDatasetId, randomizeSymbolOnDrill } = get();
    if (datasets.length === 0) {
      set({ isDatasetModalOpen: true });
      return null;
    }

    const shouldPickRandom =
      forceRandomSymbol !== undefined ? forceRandomSymbol : randomizeSymbolOnDrill;

    let targetDataset: MarketDataset;
    if (shouldPickRandom && datasets.length > 1) {
      const randomIdx = Math.floor(Math.random() * datasets.length);
      targetDataset = datasets[randomIdx];
    } else {
      targetDataset = datasets.find((d) => d.id === activeDatasetId) || datasets[0];
    }

    const totalCandles = targetDataset.candles.length;
    if (totalCandles < 10) return null;

    const minutesPerCandle = targetDataset.baseMinutes || 1;
    const candlesPerH1 = Math.max(1, Math.round(60 / minutesPerCandle));
    const targetH1Count = 200;
    const neededContextCandles = targetH1Count * candlesPerH1;

    let chosenIndex: number;
    let actualH1Count = targetH1Count;

    if (totalCandles <= neededContextCandles + 20) {
      actualH1Count = Math.max(5, Math.floor((totalCandles * 0.65) / candlesPerH1));
      const minStart = actualH1Count * candlesPerH1;
      const maxStart = totalCandles - Math.max(3, candlesPerH1 * 2);
      chosenIndex =
        maxStart > minStart
          ? Math.floor(minStart + Math.random() * (maxStart - minStart))
          : Math.min(totalCandles - 1, minStart);
    } else {
      const minStart = neededContextCandles;
      const remainingBuffer = Math.min(candlesPerH1 * 80, Math.floor(totalCandles * 0.15));
      const maxStart = Math.max(minStart + 10, totalCandles - remainingBuffer);
      chosenIndex =
        maxStart > minStart
          ? Math.floor(minStart + Math.random() * (maxStart - minStart))
          : minStart;
    }

    // Snap drill starting index to a 100% closed H1 candle boundary (exact 4xM15 = 1xH1)
    const snappedEnd = getBucketEndIndex(targetDataset.candles, chosenIndex, '1h', minutesPerCandle);
    chosenIndex =
      snappedEnd < targetDataset.candles.length - 1
        ? snappedEnd
        : getPrevBucketEndIndex(targetDataset.candles, chosenIndex, '1h', minutesPerCandle);

    // Clear old drawings & active/stale trades for a clean fresh drill
    useTradeStore.getState().resetTrades();
    useChartStore.getState().clearDrawings();
    useChartStore.getState().setTimeframe('1h');

    set({ activeDatasetId: targetDataset.id });
    // Atomic dataset load (single render, paused, triggers clean chart view reset)
    useReplayStore.getState().loadDataset(targetDataset.candles, chosenIndex, minutesPerCandle);

    const drillCandle = targetDataset.candles[chosenIndex];
    const startDate = drillCandle
      ? new Date(drillCandle.time).toLocaleString('vi-VN', {
          timeZone: 'UTC',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }) + ' UTC'
      : '';

    const drillInfo: DrillInfo = {
      symbol: targetDataset.symbol,
      timestamp: drillCandle ? drillCandle.time : Date.now(),
      h1ContextCount: actualH1Count,
      startDate,
    };

    set({ lastDrillInfo: drillInfo });
    return drillInfo;
  },
}));
