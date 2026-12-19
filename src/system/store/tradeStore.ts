import { create } from 'zustand';
import { Candle } from '../../data/timeSeries';

export type OrderType = 'BUY' | 'SELL';
export type OrderMode = 'MARKET' | 'LIMIT';

export interface Position {
  id: string;
  symbol: string;
  type: OrderType;
  mode: OrderMode;
  entryPrice: number;
  entryTime: number;
  size: number;
  riskAmount?: number;
  sl?: number;
  tp?: number;
  pnl: number;
  status: 'PENDING' | 'OPEN' | 'CLOSED';
  closePrice?: number;
  closeTime?: number;
}

interface OpenPositionInput {
  symbol: string;
  type: OrderType;
  mode?: OrderMode;
  entryPrice: number;
  entryTime: number;
  size: number;
  sl?: number;
  tp?: number;
}

interface TradeState {
  balance: number;
  equity: number;
  positions: Position[];
  history: Position[];
  prevClose: number | null;

  openPosition: (pos: OpenPositionInput) => string;
  closePosition: (id: string, closePrice: number, closeTime: number) => void;
  updatePosition: (id: string, updates: Partial<Position>) => void;
  updatePnL: (candle: Candle) => void;
  updatePnLBatch: (candles: Candle[]) => void;
  resetTrades: () => void;
}

const INITIAL_BALANCE = 100000;

function evaluateSingleCandle(
  positions: Position[],
  balance: number,
  history: Position[],
  candle: Candle
): { positions: Position[]; balance: number; history: Position[]; equity: number } {
  let newBalance = balance;
  let totalUnrealized = 0;
  let newHistory = history;
  let historyCopied = false;
  const remaining: Position[] = [];

  for (let i = 0; i < positions.length; i++) {
    const pos = positions[i];
    let currentPos = pos;

    if (pos.status === 'PENDING') {
      // Only evaluate strictly after order creation timestamp
      if (candle.time <= pos.entryTime) {
        remaining.push(pos);
        continue;
      }

      let triggered = false;
      let fillPrice = pos.entryPrice;

      if (pos.type === 'BUY' && candle.low <= pos.entryPrice) {
        triggered = true;
        if (candle.open < pos.entryPrice) fillPrice = candle.open;
      } else if (pos.type === 'SELL' && candle.high >= pos.entryPrice) {
        triggered = true;
        if (candle.open > pos.entryPrice) fillPrice = candle.open;
      }

      if (triggered) {
        currentPos = {
          ...pos,
          status: 'OPEN',
          entryPrice: fillPrice,
          pnl: 0,
        };
        remaining.push(currentPos);
      } else {
        remaining.push(pos);
      }
      continue;
    }

    // Status === 'OPEN': Evaluate SL/TP with realistic gap-through fills
    let isClosed = false;
    let exitPrice = 0;

    if (pos.type === 'BUY') {
      const hitSL = pos.sl !== undefined && candle.low <= pos.sl;
      const hitTP = pos.tp !== undefined && candle.high >= pos.tp;
      if (hitSL) {
        // Conservative: SL checked first if both hit in same candle; gap fills at open
        exitPrice = candle.open < pos.sl! ? candle.open : pos.sl!;
        isClosed = true;
      } else if (hitTP) {
        exitPrice = candle.open > pos.tp! ? candle.open : pos.tp!;
        isClosed = true;
      }
    } else {
      const hitSL = pos.sl !== undefined && candle.high >= pos.sl;
      const hitTP = pos.tp !== undefined && candle.low <= pos.tp;
      if (hitSL) {
        exitPrice = candle.open > pos.sl! ? candle.open : pos.sl!;
        isClosed = true;
      } else if (hitTP) {
        exitPrice = candle.open < pos.tp! ? candle.open : pos.tp!;
        isClosed = true;
      }
    }

    if (isClosed) {
      const finalPnl =
        pos.type === 'BUY'
          ? (exitPrice - pos.entryPrice) * pos.size
          : (pos.entryPrice - exitPrice) * pos.size;
      newBalance += finalPnl;
      if (!historyCopied) {
        newHistory = [...history];
        historyCopied = true;
      }
      newHistory.push({
        ...pos,
        status: 'CLOSED',
        pnl: finalPnl,
        closePrice: exitPrice,
        closeTime: candle.time,
      });
    } else {
      const pnl =
        pos.type === 'BUY'
          ? (candle.close - pos.entryPrice) * pos.size
          : (pos.entryPrice - candle.close) * pos.size;
      totalUnrealized += pnl;
      remaining.push(pnl !== pos.pnl ? { ...pos, pnl } : pos);
    }
  }

  return {
    positions: remaining,
    balance: newBalance,
    history: newHistory,
    equity: newBalance + totalUnrealized,
  };
}

export const useTradeStore = create<TradeState>((set) => ({
  balance: INITIAL_BALANCE,
  equity: INITIAL_BALANCE,
  positions: [],
  history: [],
  prevClose: null,

  openPosition: (pos) => {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8).toUpperCase()
        : `T${Date.now().toString(36).toUpperCase()}`;

    const mode: OrderMode = pos.mode || 'LIMIT';
    const status = mode === 'MARKET' ? 'OPEN' : 'PENDING';
    let positionSize = pos.size;
    let riskAmount: number | undefined = undefined;

    // When SL is valid and distinct from entry, size is computed strictly from $ risk
    if (pos.sl !== undefined && pos.sl > 0 && Math.abs(pos.entryPrice - pos.sl) > 0) {
      riskAmount = pos.size;
      positionSize = pos.size / Math.abs(pos.entryPrice - pos.sl);
    }

    const newPos: Position = {
      id,
      symbol: pos.symbol || 'UNKNOWN',
      type: pos.type,
      mode,
      entryPrice: pos.entryPrice,
      entryTime: pos.entryTime,
      size: positionSize,
      riskAmount,
      sl: pos.sl && pos.sl > 0 ? pos.sl : undefined,
      tp: pos.tp && pos.tp > 0 ? pos.tp : undefined,
      pnl: 0,
      status,
    };

    set((state) => ({
      positions: [...state.positions, newPos],
    }));
    return id;
  },

  closePosition: (id, closePrice, closeTime) =>
    set((state) => {
      const pos = state.positions.find((p) => p.id === id);
      if (!pos) return state;

      // Canceling a PENDING order simply removes it without affecting balance/history
      if (pos.status === 'PENDING') {
        const remaining = state.positions.filter((p) => p.id !== id);
        return {
          positions: remaining,
          equity: state.balance + remaining.reduce((acc, p) => acc + p.pnl, 0),
        };
      }

      const pnl =
        pos.type === 'BUY'
          ? (closePrice - pos.entryPrice) * pos.size
          : (pos.entryPrice - closePrice) * pos.size;

      const closedPos: Position = {
        ...pos,
        status: 'CLOSED',
        closePrice,
        closeTime,
        pnl,
      };
      const remaining = state.positions.filter((p) => p.id !== id);
      const newBalance = state.balance + pnl;

      return {
        positions: remaining,
        history: [...state.history, closedPos],
        balance: newBalance,
        equity: newBalance + remaining.reduce((acc, p) => acc + p.pnl, 0),
      };
    }),

  updatePosition: (id, updates) =>
    set((state) => ({
      positions: state.positions.map((p) => {
        if (p.id !== id) return p;
        const next = { ...p, ...updates };
        // Keep risk-based sizing accurate if SL or Entry is dragged on chart
        if (
          next.riskAmount &&
          next.sl !== undefined &&
          Math.abs(next.entryPrice - next.sl) > 0 &&
          (updates.sl !== undefined || updates.entryPrice !== undefined)
        ) {
          next.size = next.riskAmount / Math.abs(next.entryPrice - next.sl);
        }
        return next;
      }),
    })),

  updatePnL: (candle) =>
    set((state) => {
      if (state.positions.length === 0) {
        return state.prevClose === candle.close ? state : { prevClose: candle.close };
      }
      const res = evaluateSingleCandle(state.positions, state.balance, state.history, candle);
      return {
        ...res,
        prevClose: candle.close,
      };
    }),

  // Evaluates EVERY intermediate candle between replay steps so SL/TP and LIMIT fills are never skipped!
  updatePnLBatch: (candles) =>
    set((state) => {
      if (candles.length === 0) return state;
      const lastCandle = candles[candles.length - 1];
      if (state.positions.length === 0) {
        return state.prevClose === lastCandle.close ? state : { prevClose: lastCandle.close };
      }

      let curPositions = state.positions;
      let curBalance = state.balance;
      let curHistory = state.history;
      let curEquity = state.equity;

      for (let i = 0; i < candles.length; i++) {
        if (curPositions.length === 0) break;
        const res = evaluateSingleCandle(curPositions, curBalance, curHistory, candles[i]);
        curPositions = res.positions;
        curBalance = res.balance;
        curHistory = res.history;
        curEquity = res.equity;
      }

      return {
        positions: curPositions,
        balance: curBalance,
        history: curHistory,
        equity: curEquity,
        prevClose: lastCandle.close,
      };
    }),

  resetTrades: () =>
    set({
      balance: INITIAL_BALANCE,
      equity: INITIAL_BALANCE,
      positions: [],
      history: [],
      prevClose: null,
    }),
}));
