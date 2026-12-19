import { create } from 'zustand';

export type DrawingType =
  | 'cursor'
  | 'trendline'
  | 'rectangle'
  | 'fibonacci'
  | 'text'
  | 'long'
  | 'short'
  | 'callout'
  | 'hline'
  | 'measure';

export interface DrawingPoint {
  x: number;
  y: number;
  time?: number;
  price?: number;
  index?: number;
}

export interface Drawing {
  id: string;
  type: DrawingType;
  points: DrawingPoint[];
  color?: string;
  backgroundColor?: string;
  fontSize?: number;
  text?: string;
  lineWidth?: number;
  opacity?: number;
  settings?: any;
  status?: 'PENDING' | 'OPEN' | 'CLOSED';
  pnl?: number;
  positionId?: string;
}

export interface ChartTheme {
  bullColor: string;
  bearColor: string;
  backgroundColor: string;
  gridColor: string;
  textColor: string;
  accentColor: string;
}

export interface ToastNotice {
  id: number;
  message: string;
  type?: 'info' | 'success' | 'error';
}

export const getDefaultTheme = (isDark: boolean): ChartTheme => ({
  bullColor: '#089981',
  bearColor: '#f23645',
  backgroundColor: isDark ? '#131722' : '#ffffff',
  gridColor: isDark ? '#1f2430' : '#edf0f5',
  textColor: isDark ? '#d1d4dc' : '#131722',
  accentColor: '#2962ff',
});

interface ChartState {
  showEMA: boolean;
  setShowEMA: (show: boolean) => void;

  timeframe: string;
  setTimeframe: (tf: string) => void;

  activeTool: DrawingType;
  setActiveTool: (tool: DrawingType) => void;

  selectedDrawingId: string | null;
  setSelectedDrawingId: (id: string | null) => void;

  drawings: Drawing[];
  addDrawing: (drawing: Drawing) => void;
  updateDrawing: (id: string, drawing: Partial<Drawing>) => void;
  deleteDrawing: (id: string) => void;
  clearDrawings: () => void;
  bringToFront: (id: string) => void;
  sendToBack: (id: string) => void;

  // Custom theme overrides (merged cleanly with light/dark mode defaults)
  customColors: Partial<ChartTheme>;
  setTheme: (theme: Partial<ChartTheme>) => void;
  resetTheme: () => void;

  rightPanelTab: 'watchlist' | 'trade';
  setRightPanelTab: (tab: 'watchlist' | 'trade') => void;

  tradeModal: {
    isOpen: boolean;
    type: 'BUY' | 'SELL';
    entry: number;
    sl: number;
    tp: number;
  } | null;
  setTradeModal: (modal: ChartState['tradeModal']) => void;

  toast: ToastNotice | null;
  showToast: (message: string, type?: ToastNotice['type']) => void;
  clearToast: () => void;
}

export const useChartStore = create<ChartState>((set) => ({
  // Blank chart by default as preferred by the user
  showEMA: false,
  setShowEMA: (show) => set({ showEMA: show }),

  timeframe: '1h',
  setTimeframe: (tf) => set({ timeframe: tf }),

  activeTool: 'cursor',
  setActiveTool: (tool) => set({ activeTool: tool }),

  selectedDrawingId: null,
  setSelectedDrawingId: (id) => set({ selectedDrawingId: id }),

  drawings: [],
  addDrawing: (drawing) => set((state) => ({ drawings: [...state.drawings, drawing] })),
  updateDrawing: (id, updated) =>
    set((state) => ({
      drawings: state.drawings.map((d) => (d.id === id ? { ...d, ...updated } : d)),
    })),
  deleteDrawing: (id) =>
    set((state) => ({
      drawings: state.drawings.filter((d) => d.id !== id),
      selectedDrawingId: state.selectedDrawingId === id ? null : state.selectedDrawingId,
    })),
  clearDrawings: () => set({ drawings: [], selectedDrawingId: null }),
  bringToFront: (id) =>
    set((state) => {
      const drawing = state.drawings.find((d) => d.id === id);
      if (!drawing) return state;
      return {
        drawings: [...state.drawings.filter((d) => d.id !== id), drawing],
      };
    }),
  sendToBack: (id) =>
    set((state) => {
      const drawing = state.drawings.find((d) => d.id === id);
      if (!drawing) return state;
      return {
        drawings: [drawing, ...state.drawings.filter((d) => d.id !== id)],
      };
    }),

  customColors: {},
  setTheme: (newTheme) =>
    set((state) => ({ customColors: { ...state.customColors, ...newTheme } })),
  resetTheme: () => set({ customColors: {} }),

  rightPanelTab: 'trade',
  setRightPanelTab: (tab) => set({ rightPanelTab: tab }),

  tradeModal: null,
  setTradeModal: (modal) => set({ tradeModal: modal }),

  toast: null,
  showToast: (message, type = 'info') =>
    set({ toast: { id: Date.now(), message, type } }),
  clearToast: () => set({ toast: null }),
}));
