import React, { useEffect, useState } from 'react';
import { useChartStore } from '../store/chartStore';
import { useTradeStore } from '../store/tradeStore';
import { useReplayStore } from '../store/replayStore';
import { useDatasetStore } from '../store/datasetStore';
import { formatPrice, getPricePrecision } from '../../data/timeframeUtils';
import { TrendingUp, X, Plus, Trash2, ArrowUpRight, ArrowDownLeft, RotateCcw } from 'lucide-react';

export const RightPanel: React.FC = () => {
  const { rightPanelTab, setRightPanelTab, timeframe } = useChartStore();
  const { positions, history, balance, equity, closePosition, resetTrades } = useTradeStore();
  const { candles, currentIndex } = useReplayStore();
  const { datasets, activeDatasetId, selectDataset, removeDataset, setIsDatasetModalOpen } =
    useDatasetStore();

  const [nowText, setNowText] = useState('');
  const currentCandle = candles[currentIndex];
  const precision = currentCandle ? getPricePrecision(currentCandle.close) : 2;

  useEffect(() => {
    const updateClock = () => {
      setNowText(new Date().toLocaleTimeString([], { hour12: false }));
    };
    updateClock();
    const t = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(t);
  }, []);

  const pnl = equity - balance;
  const pnlPercent = balance > 0 ? (pnl / balance) * 100 : 0;

  return (
    <aside className="w-full h-full bg-bg-primary flex flex-col select-none md:border-l border-border">
      {/* Tabs */}
      <div className="flex border-b border-border shrink-0">
        <button
          onClick={() => setRightPanelTab('trade')}
          className={`flex-1 py-2.5 text-[11px] font-semibold transition-colors border-b-2 ${
            rightPanelTab === 'trade'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          }`}
        >
          Tài khoản
        </button>
        <button
          onClick={() => setRightPanelTab('watchlist')}
          className={`flex-1 py-2.5 text-[11px] font-semibold transition-colors border-b-2 ${
            rightPanelTab === 'watchlist'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          }`}
        >
          Cặp tiền ({datasets.length})
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {rightPanelTab === 'trade' ? (
          <div className="flex flex-col">
            {/* Account Summary */}
            <div className="p-3.5 border-b border-border space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-text-secondary">Tài khoản luyện tập</span>
                {(positions.length > 0 || history.length > 0 || balance !== 100000) && (
                  <button
                    onClick={resetTrades}
                    className="text-[10px] text-text-secondary hover:text-accent flex items-center gap-1 transition-colors"
                    title="Đặt lại số dư $100,000 và xóa lịch sử"
                  >
                    <RotateCcw size={11} />
                    <span>Đặt lại</span>
                  </button>
                )}
              </div>

              <div className="flex justify-between items-baseline">
                <span className="text-[11px] text-text-secondary">Equity</span>
                <span className="text-lg font-mono tabular-nums font-bold text-text-primary">
                  ${equity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div className="flex justify-between items-center text-[11px]">
                <span className="text-text-secondary">Balance</span>
                <span className="font-mono tabular-nums font-medium text-text-primary">
                  ${balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div className="flex justify-between items-center text-[11px]">
                <span className="text-text-secondary">Lãi/Lỗ mở</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    pnl >= 0 ? 'text-bull' : 'text-bear'
                  }`}
                >
                  {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} ({pnlPercent.toFixed(2)}%)
                </span>
              </div>
            </div>

            {/* Active Positions */}
            <div>
              <div className="px-3.5 py-2 border-b border-border bg-bg-secondary flex justify-between items-center text-[11px]">
                <span className="font-semibold text-text-secondary">Lệnh đang mở</span>
                <span className="font-mono tabular-nums text-text-primary">{positions.length}</span>
              </div>

              <div className="divide-y divide-border">
                {positions.length > 0 ? (
                  positions.map((pos) => {
                    const isPending = pos.status === 'PENDING';
                    return (
                      <div key={pos.id} className="p-3 hover:bg-bg-secondary/60 transition-colors">
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {pos.type === 'BUY' ? (
                              <ArrowUpRight size={14} className="text-bull shrink-0" />
                            ) : (
                              <ArrowDownLeft size={14} className="text-bear shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-text-primary truncate">
                                {pos.type} {pos.symbol}
                                <span className="ml-1.5 text-[10px] font-normal text-text-secondary">
                                  {isPending ? 'Limit' : 'Open'}
                                </span>
                              </div>
                              <div className="text-[10px] text-text-secondary font-mono tabular-nums">
                                @ {formatPrice(pos.entryPrice, precision)}
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() => {
                              if (currentCandle) {
                                closePosition(pos.id, currentCandle.close, currentCandle.time);
                              }
                            }}
                            className="text-text-secondary hover:text-bear p-1 transition-colors shrink-0"
                            title={isPending ? 'Hủy lệnh chờ' : 'Đóng lệnh'}
                          >
                            <X size={13} />
                          </button>
                        </div>

                        <div className="flex justify-between items-end mt-2 text-[10px]">
                          <div className="space-y-0.5 font-mono tabular-nums text-text-secondary">
                            <div>Size: {pos.size.toFixed(2)}</div>
                            <div>
                              SL:{' '}
                              <span className="text-bear">
                                {pos.sl !== undefined ? formatPrice(pos.sl, precision) : '—'}
                              </span>
                            </div>
                            <div>
                              TP:{' '}
                              <span className="text-bull">
                                {pos.tp !== undefined ? formatPrice(pos.tp, precision) : '—'}
                              </span>
                            </div>
                          </div>

                          {!isPending && (
                            <span
                              className={`text-sm font-mono tabular-nums font-bold ${
                                pos.pnl >= 0 ? 'text-bull' : 'text-bear'
                              }`}
                            >
                              {pos.pnl >= 0 ? '+' : ''}${pos.pnl.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-8 flex flex-col items-center justify-center gap-1.5 text-text-secondary opacity-60">
                    <TrendingUp size={18} />
                    <span className="text-[11px]">Chưa có lệnh đang mở</span>
                  </div>
                )}
              </div>
            </div>

            {/* Recent Closed Trades */}
            <div>
              <div className="px-3.5 py-2 border-y border-border bg-bg-secondary flex justify-between items-center text-[11px]">
                <span className="font-semibold text-text-secondary">Lệnh gần đây</span>
                <span className="font-mono tabular-nums text-text-secondary">{history.length}</span>
              </div>
              <div className="divide-y divide-border">
                {history.length === 0 ? (
                  <div className="py-6 text-center text-[11px] text-text-secondary opacity-60">
                    Chưa có lịch sử lệnh
                  </div>
                ) : (
                  history
                    .slice(-8)
                    .reverse()
                    .map((h) => (
                      <div
                        key={h.id}
                        className="px-3.5 py-2 flex justify-between items-center text-[11px]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`font-semibold ${
                              h.type === 'BUY' ? 'text-bull' : 'text-bear'
                            }`}
                          >
                            {h.type}
                          </span>
                          <span className="text-text-secondary font-mono truncate">{h.symbol}</span>
                        </div>
                        <span
                          className={`font-mono tabular-nums font-semibold ${
                            h.pnl >= 0 ? 'text-bull' : 'text-bear'
                          }`}
                        >
                          {h.pnl >= 0 ? '+' : ''}${h.pnl.toFixed(2)}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Real working Watchlist linked directly to user's loaded CSV datasets */
          <div className="flex flex-col h-full">
            <div className="p-2.5 border-b border-border flex items-center justify-between">
              <span className="text-[11px] font-medium text-text-secondary">
                Danh sách CSV đã nạp
              </span>
              <button
                onClick={() => setIsDatasetModalOpen(true)}
                className="text-[11px] font-medium text-accent hover:underline flex items-center gap-1"
              >
                <Plus size={12} />
                <span>Thêm</span>
              </button>
            </div>

            {datasets.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
                <TrendingUp size={22} className="text-text-secondary opacity-40" />
                <p className="text-[11px] text-text-secondary leading-relaxed">
                  Chưa có file CSV nào. Hãy nạp dữ liệu để chuyển nhanh giữa các cặp tiền.
                </p>
                <button
                  onClick={() => setIsDatasetModalOpen(true)}
                  className="px-3.5 py-1.5 bg-accent hover:bg-accent-hover text-white text-[11px] font-semibold rounded-md transition-colors"
                >
                  Nạp file CSV
                </button>
              </div>
            ) : (
              <div className="divide-y divide-border overflow-y-auto flex-1">
                {datasets.map((ds) => {
                  const isActive = ds.id === activeDatasetId;
                  return (
                    <div
                      key={ds.id}
                      onClick={() => selectDataset(ds.id)}
                      className={`px-3 py-2.5 flex items-center justify-between cursor-pointer transition-colors group ${
                        isActive ? 'bg-accent/10' : 'hover:bg-bg-secondary'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-xs font-mono font-bold truncate ${
                              isActive ? 'text-accent' : 'text-text-primary'
                            }`}
                          >
                            {ds.symbol}
                          </span>
                          <span className="text-[10px] text-text-secondary">
                            {ds.baseTimeframe || '1m'}
                          </span>
                        </div>
                        <div className="text-[10px] text-text-secondary font-mono tabular-nums">
                          {ds.candles.length.toLocaleString()} nến
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeDataset(ds.id);
                        }}
                        className="p-1 text-text-secondary hover:text-bear opacity-60 group-hover:opacity-100 transition-opacity"
                        title="Xóa file CSV"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Clean Footer */}
      <div className="px-3.5 py-2 border-t border-border bg-bg-secondary flex justify-between items-center text-[10px] shrink-0">
        <span className="font-mono tabular-nums text-text-secondary">{nowText}</span>
        <span className="font-semibold text-accent">{timeframe} · UTC</span>
      </div>
    </aside>
  );
};
