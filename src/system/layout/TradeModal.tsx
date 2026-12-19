import React, { useState, useEffect } from 'react';
import { useChartStore } from '../store/chartStore';
import { useTradeStore, OrderMode } from '../store/tradeStore';
import { useReplayStore } from '../store/replayStore';
import { useDatasetStore } from '../store/datasetStore';
import { X } from 'lucide-react';

export const TradeModal: React.FC = () => {
  const { tradeModal, setTradeModal, showToast } = useChartStore();
  const { openPosition } = useTradeStore();
  const { tradeAmount, candles, currentIndex } = useReplayStore();
  const { datasets, activeDatasetId } = useDatasetStore();
  const activeDataset = datasets.find((d) => d.id === activeDatasetId);
  const currentCandle = candles[currentIndex];

  const [mode, setMode] = useState<OrderMode>('LIMIT');
  const [data, setData] = useState({
    entry: 0,
    sl: 0,
    tp: 0,
    risk: 100,
  });

  useEffect(() => {
    if (tradeModal) {
      setMode('LIMIT');
      setData({
        entry: tradeModal.entry,
        sl: tradeModal.sl,
        tp: tradeModal.tp,
        risk: tradeAmount,
      });
    }
  }, [tradeModal, tradeAmount]);

  useEffect(() => {
    if (!tradeModal?.isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTradeModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tradeModal?.isOpen, setTradeModal]);

  if (!tradeModal || !tradeModal.isOpen) return null;

  const effectiveEntry = mode === 'MARKET' && currentCandle ? currentCandle.close : data.entry;
  const riskDist = Math.abs(effectiveEntry - data.sl);
  const rewardDist = Math.abs(data.tp - effectiveEntry);
  const rr = riskDist > 0 ? (rewardDist / riskDist).toFixed(2) : '0.00';
  // Exact same formula used in tradeStore.ts openPosition()
  const exactSize = riskDist > 0 ? data.risk / riskDist : data.risk;

  const handleTrade = () => {
    if (!currentCandle) {
      showToast('Chưa có dữ liệu nến.', 'error');
      return;
    }
    if (!isFinite(effectiveEntry) || effectiveEntry <= 0) {
      showToast('Giá vào lệnh không hợp lệ.', 'error');
      return;
    }
    openPosition({
      symbol: activeDataset?.symbol || 'CUSTOM',
      type: tradeModal.type,
      mode,
      entryPrice: effectiveEntry,
      entryTime: currentCandle.time,
      size: Math.max(1, data.risk),
      sl: data.sl > 0 ? data.sl : undefined,
      tp: data.tp > 0 ? data.tp : undefined,
    });
    showToast(`Đã đặt lệnh ${tradeModal.type} ${mode} (${activeDataset?.symbol || 'CSV'})`, 'success');
    setTradeModal(null);
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 backdrop-blur-[2px]"
      onClick={() => setTradeModal(null)}
    >
      <div
        className="w-full max-w-sm bg-bg-secondary border border-border rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-bold ${
                tradeModal.type === 'BUY' ? 'text-bull' : 'text-bear'
              }`}
            >
              {tradeModal.type}
            </span>
            <h3 className="text-sm font-semibold text-text-primary">
              Đặt lệnh · {activeDataset?.symbol || 'CSV'}
            </h3>
          </div>
          <button onClick={() => setTradeModal(null)} className="tv-button w-7 h-7">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-bg-primary rounded-md border border-border">
            <button
              onClick={() => setMode('LIMIT')}
              className={`py-1.5 text-xs font-medium rounded transition-colors ${
                mode === 'LIMIT' ? 'bg-bg-elevated text-text-primary font-semibold' : 'text-text-secondary'
              }`}
            >
              Limit
            </button>
            <button
              onClick={() => setMode('MARKET')}
              className={`py-1.5 text-xs font-medium rounded transition-colors ${
                mode === 'MARKET' ? 'bg-bg-elevated text-text-primary font-semibold' : 'text-text-secondary'
              }`}
            >
              Market
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex flex-col gap-1">
              <span className="text-text-secondary font-medium">Rủi ro tối đa (USD)</span>
              <input
                type="number"
                min={1}
                value={data.risk}
                onChange={(e) => setData((prev) => ({ ...prev, risk: Number(e.target.value) }))}
                className="bg-bg-primary border border-border rounded-lg px-3 py-2 text-xs outline-none focus:border-accent font-mono tabular-nums"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-text-secondary font-medium">Giá vào lệnh (Entry)</span>
              <input
                type="number"
                step="any"
                disabled={mode === 'MARKET'}
                value={effectiveEntry}
                onChange={(e) => setData((prev) => ({ ...prev, entry: Number(e.target.value) }))}
                className="bg-bg-primary border border-border rounded-lg px-3 py-2 text-xs outline-none focus:border-accent font-mono tabular-nums disabled:opacity-60"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-bear font-medium">Stop Loss</span>
                <input
                  type="number"
                  step="any"
                  value={data.sl}
                  onChange={(e) => setData((prev) => ({ ...prev, sl: Number(e.target.value) }))}
                  className="bg-bg-primary border border-border rounded-lg px-3 py-2 text-xs outline-none focus:border-bear font-mono tabular-nums text-bear"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-bull font-medium">Take Profit</span>
                <input
                  type="number"
                  step="any"
                  value={data.tp}
                  onChange={(e) => setData((prev) => ({ ...prev, tp: Number(e.target.value) }))}
                  className="bg-bg-primary border border-border rounded-lg px-3 py-2 text-xs outline-none focus:border-bull font-mono tabular-nums text-bull"
                />
              </label>
            </div>
          </div>

          <div className="p-3 bg-bg-primary rounded-lg border border-border space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-text-secondary">Tỉ lệ R:R</span>
              <span className="font-mono tabular-nums font-semibold text-text-primary">
                1 : {rr}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Khối lượng (Units)</span>
              <span className="font-mono tabular-nums font-semibold text-accent">
                {exactSize.toFixed(2)}
              </span>
            </div>
          </div>

          <button
            onClick={handleTrade}
            className={`w-full py-2.5 rounded-lg font-semibold text-xs text-white transition-opacity hover:opacity-90 ${
              tradeModal.type === 'BUY' ? 'bg-bull' : 'bg-bear'
            }`}
          >
            Xác nhận {tradeModal.type} {mode}
          </button>
        </div>
      </div>
    </div>
  );
};
