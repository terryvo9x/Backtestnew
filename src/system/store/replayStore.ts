import { create } from 'zustand';
import { Candle } from '../../data/timeSeries';
import { getNextBucketEndIndex, getPrevBucketEndIndex } from '../../data/timeframeUtils';

interface ReplayState {
  candles: Candle[];
  baseMinutes: number;
  currentIndex: number;
  prevIndex: number;
  isPlaying: boolean;
  speed: number;
  tradeAmount: number;
  resetCounter: number;

  setCandles: (candles: Candle[], baseMinutes?: number) => void;
  loadDataset: (candles: Candle[], targetIndex: number, baseMinutes?: number) => void;
  setCurrentIndex: (index: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setTradeAmount: (amount: number) => void;
  nextStep: (step?: number) => void;
  prevStep: (step?: number) => void;
  nextTimeframeStep: (timeframe: string) => void;
  prevTimeframeStep: (timeframe: string) => void;
  triggerResetView: () => void;
}

export const useReplayStore = create<ReplayState>((set) => ({
  candles: [],
  baseMinutes: 1,
  currentIndex: 0,
  prevIndex: 0,
  isPlaying: false,
  speed: 1,
  tradeAmount: 100,
  resetCounter: 0,

  setCandles: (candles, baseMinutes = 1) =>
    set((state) => {
      const idx = candles.length > 0 ? Math.min(100, candles.length - 1) : 0;
      return {
        candles,
        baseMinutes: Math.max(1, baseMinutes),
        currentIndex: idx,
        prevIndex: idx,
        resetCounter: state.resetCounter + 1,
      };
    }),

  // Atomic load prevents double-render when switching dataset or starting random drill
  loadDataset: (candles, targetIndex, baseMinutes = 1) =>
    set((state) => {
      const clampedIdx = candles.length > 0
        ? Math.max(0, Math.min(targetIndex, candles.length - 1))
        : 0;
      return {
        candles,
        baseMinutes: Math.max(1, baseMinutes),
        currentIndex: clampedIdx,
        prevIndex: clampedIdx,
        isPlaying: false,
        resetCounter: state.resetCounter + 1,
      };
    }),

  setCurrentIndex: (index) =>
    set((state) => {
      const clamped = state.candles.length > 0
        ? Math.max(0, Math.min(index, state.candles.length - 1))
        : 0;
      return {
        prevIndex: state.currentIndex,
        currentIndex: clamped,
      };
    }),

  setIsPlaying: (playing) => set({ isPlaying: playing }),
  setSpeed: (speed) => set({ speed: Math.max(1, Math.min(100, speed)) }),
  setTradeAmount: (tradeAmount) => set({ tradeAmount: Math.max(1, tradeAmount) }),

  nextStep: (step = 1) =>
    set((state) => {
      if (state.candles.length === 0) return state;
      const next = Math.min(state.currentIndex + step, state.candles.length - 1);
      if (next === state.currentIndex) {
        return { isPlaying: false }; // Auto-pause at end of data instead of looping forever
      }
      return {
        prevIndex: state.currentIndex,
        currentIndex: next,
      };
    }),

  prevStep: (step = 1) =>
    set((state) => {
      if (state.candles.length === 0) return state;
      const prev = Math.max(0, state.currentIndex - step);
      if (prev === state.currentIndex) return state;
      return {
        prevIndex: state.currentIndex,
        currentIndex: prev,
        isPlaying: false,
      };
    }),

  nextTimeframeStep: (timeframe) =>
    set((state) => {
      if (state.candles.length === 0) return state;
      const next = getNextBucketEndIndex(
        state.candles,
        state.currentIndex,
        timeframe,
        state.baseMinutes
      );
      if (next === state.currentIndex) {
        return { isPlaying: false };
      }
      return {
        prevIndex: state.currentIndex,
        currentIndex: next,
      };
    }),

  prevTimeframeStep: (timeframe) =>
    set((state) => {
      if (state.candles.length === 0) return state;
      const prev = getPrevBucketEndIndex(
        state.candles,
        state.currentIndex,
        timeframe,
        state.baseMinutes
      );
      if (prev === state.currentIndex) return state;
      return {
        prevIndex: state.currentIndex,
        currentIndex: prev,
        isPlaying: false,
      };
    }),

  triggerResetView: () => set((state) => ({ resetCounter: state.resetCounter + 1 })),
}));
