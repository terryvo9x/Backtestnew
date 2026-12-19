import React, { useEffect, useRef, useState } from 'react';
import { useTradeStore } from '../store/tradeStore';
import { useReplayStore } from '../store/replayStore';
import { useChartStore } from '../store/chartStore';
import { formatPrice } from '../../data/timeframeUtils';
import { History, FileText, Download } from 'lucide-react';
import * as ReactWindow from 'react-window';

function formatUTC(timestamp?: number): string {
  if (!timestamp) return '—';
  const d = new Date(timestamp);
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${min}`;
}

export const BottomPanel: React.FC = () => {
  const { history, positions, balance, equity } = useTradeStore();
  const { showToast } = useChartStore();
  const [activeTab, setActiveTab] = useState<'journal' | 'active'>('journal');
  const listContainerRef = useRef<HTMLDivElement>(null);
  const [listHeight, setListHeight] = useState(160);

  // Dynamically measure container height so react-window never clips when dragging panel handle
  useEffect(() => {
    const el = listContainerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const h = Math.floor(entries[0].contentRect.height);
      if (h > 0) setListHeight(h);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const FixedSizeList =
    (ReactWindow as any).FixedSizeList || (ReactWindow as any).default?.FixedSizeList;

  const handleExportCSV = () => {
    if (history.length === 0) {
      showToast('Chưa có lịch sử lệnh để xuất CSV.', 'info');
      return;
    }
    const headers = ['ID', 'Symbol', 'Side', 'Mode', 'EntryTimeUTC', 'CloseTimeUTC', 'EntryPrice', 'ClosePrice', 'SL', 'TP', 'Size', 'PnL'];
    const rows = history.map((t) => [
      t.id,
      t.symbol,
      t.type,
      t.mode,
      new Date(t.entryTime).toISOString(),
      t.closeTime ? new Date(t.closeTime).toISOString() : '',
      t.entryPrice,
      t.closePrice ?? '',
      t.sl ?? '',
      t.tp ?? '',
      t.size.toFixed(4),
      t.pnl.toFixed(2),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradereplay_journal_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Đã xuất ${history.length} lệnh ra file CSV.`, 'success');
  };

  const totalWins = history.filter((h) => h.pnl > 0).length;
  const winRate = history.length > 0 ? ((totalWins / history.length) * 100).toFixed(1) : null;

  const HistoryRow = ({ index, style }: { index: number; style: React.CSSProperties }) => {
    const trade = history[history.length - 1 - index];
    return (
      <div
        style={style}
        className="flex items-center hover:bg-bg-secondary transition-colors border-b border-border text-[11px]"
      >
        <div className="w-20 px-3 font-mono text-text-secondary truncate">{trade.id}</div>
        <div className="w-20 px-3 font-mono font-semibold text-text-primary truncate">{trade.symbol}</div>
        <div className="w-16 px-3">
          <span className={`font-semibold ${trade.type === 'BUY' ? 'text-bull' : 'text-bear'}`}>
            {trade.type}
          </span>
        </div>
        <div className="flex-1 px-3 font-mono tabular-nums">{formatPrice(trade.entryPrice)}</div>
        <div className="flex-1 px-3 font-mono tabular-nums">
          {trade.closePrice !== undefined ? formatPrice(trade.closePrice) : '—'}
        </div>
        <div
          className={`w-28 px-3 font-mono tabular-nums font-semibold ${
            trade.pnl >= 0 ? 'text-bull' : 'text-bear'
          }`}
        >
          {trade.pnl >= 0 ? '+' : ''}${trade.pnl.toFixed(2)}
        </div>
        <div className="w-36 px-3 text-text-secondary font-mono tabular-nums text-[10px]">
          {formatUTC(trade.closeTime)}
        </div>
      </div>
    );
  };

  const PositionRow = ({ index, style }: { index: number; style: React.CSSProperties }) => {
    const pos = positions[index];
    const isPending = pos.status === 'PENDING';
    return (
      <div
        style={style}
        className="flex items-center hover:bg-bg-secondary transition-colors border-b border-border text-[11px]"
      >
        <div className="w-20 px-3 font-mono text-text-secondary truncate">{pos.id}</div>
        <div className="w-20 px-3 font-mono font-semibold text-text-primary truncate">{pos.symbol}</div>
        <div className="w-24 px-3">
          <span className={`font-semibold ${pos.type === 'BUY' ? 'text-bull' : 'text-bear'}`}>
            {pos.type}
          </span>
          <span className="ml-1 text-[10px] text-text-secondary">
            {isPending ? 'Limit' : 'Open'}
          </span>
        </div>
        <div className="flex-1 px-3 font-mono tabular-nums">{formatPrice(pos.entryPrice)}</div>
        <div className="w-24 px-3 font-mono tabular-nums">{pos.size.toFixed(2)}</div>
        <div
          className={`w-28 px-3 font-mono tabular-nums font-semibold ${
            isPending ? 'text-text-secondary' : pos.pnl >= 0 ? 'text-bull' : 'text-bear'
          }`}
        >
          {isPending ? 'Chờ khớp' : `${pos.pnl >= 0 ? '+' : ''}$${pos.pnl.toFixed(2)}`}
        </div>
        <div className="w-36 px-3 text-text-secondary font-mono tabular-nums text-[10px]">
          {formatUTC(pos.entryTime)}
        </div>
        <div className="w-20 px-3 text-right">
          <button
            onClick={() => {
              const { candles, currentIndex } = useReplayStore.getState();
              const currentCandle = candles[currentIndex];
              if (currentCandle) {
                useTradeStore.getState().closePosition(pos.id, currentCandle.close, currentCandle.time);
              }
            }}
            className="text-[10px] font-medium text-bear hover:underline"
          >
            {isPending ? 'Hủy' : 'Đóng'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full h-full bg-bg-primary flex flex-col select-none border-t border-border">
      {/* Header Bar */}
      <div className="h-9 border-b border-border bg-bg-secondary flex items-center px-2 justify-between shrink-0">
        <div className="flex items-center h-full gap-1">
          <button
            onClick={() => setActiveTab('journal')}
            className={`h-full px-3 flex items-center gap-1.5 text-[11px] font-semibold border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'journal'
                ? 'text-accent border-accent'
                : 'text-text-secondary hover:text-text-primary border-transparent'
            }`}
          >
            <History size={13} />
            <span>Nhật ký lệnh ({history.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('active')}
            className={`h-full px-3 flex items-center gap-1.5 text-[11px] font-semibold border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'active'
                ? 'text-accent border-accent'
                : 'text-text-secondary hover:text-text-primary border-transparent'
            }`}
          >
            <FileText size={13} />
            <span>Đang mở ({positions.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-4 text-[11px]">
          {winRate !== null && (
            <span className="hidden md:inline text-text-secondary font-mono tabular-nums">
              Winrate <span className="text-text-primary font-semibold">{winRate}%</span>
            </span>
          )}
          <span className="hidden sm:inline text-text-secondary font-mono tabular-nums">
            Balance{' '}
            <span className="text-text-primary font-semibold">
              ${balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </span>
          <span className="text-text-secondary font-mono tabular-nums">
            Equity{' '}
            <span className={`font-semibold ${equity >= balance ? 'text-bull' : 'text-bear'}`}>
              ${equity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </span>
          <button
            onClick={handleExportCSV}
            className="tv-button w-7 h-7"
            title="Xuất nhật ký lệnh ra CSV"
          >
            <Download size={13} />
          </button>
        </div>
      </div>

      {/* Column Headers */}
      {activeTab === 'journal' ? (
        <div className="flex items-center bg-bg-secondary/60 text-text-secondary border-b border-border text-[10px] font-semibold h-7 shrink-0">
          <div className="w-20 px-3">ID</div>
          <div className="w-20 px-3">Cặp</div>
          <div className="w-16 px-3">Chiều</div>
          <div className="flex-1 px-3">Giá vào</div>
          <div className="flex-1 px-3">Giá đóng</div>
          <div className="w-28 px-3">Lãi/Lỗ</div>
          <div className="w-36 px-3">Thời gian (UTC)</div>
        </div>
      ) : (
        <div className="flex items-center bg-bg-secondary/60 text-text-secondary border-b border-border text-[10px] font-semibold h-7 shrink-0">
          <div className="w-20 px-3">ID</div>
          <div className="w-20 px-3">Cặp</div>
          <div className="w-24 px-3">Loại</div>
          <div className="flex-1 px-3">Giá vào</div>
          <div className="w-24 px-3">Khối lượng</div>
          <div className="w-28 px-3">Lãi/Lỗ mở</div>
          <div className="w-36 px-3">Thời gian (UTC)</div>
          <div className="w-20 px-3 text-right">Thao tác</div>
        </div>
      )}

      {/* Virtualized Rows with Dynamic ResizeObserver Height */}
      <div ref={listContainerRef} className="flex-1 overflow-hidden">
        {activeTab === 'journal' ? (
          history.length > 0 && FixedSizeList ? (
            <FixedSizeList
              height={listHeight}
              itemCount={history.length}
              itemSize={30}
              width="100%"
            >
              {HistoryRow}
            </FixedSizeList>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-text-secondary opacity-60">
              <History size={24} className="mb-1.5" />
              <p className="text-xs">Chưa có lệnh nào đã đóng.</p>
            </div>
          )
        ) : positions.length > 0 && FixedSizeList ? (
          <FixedSizeList
            height={listHeight}
            itemCount={positions.length}
            itemSize={30}
            width="100%"
          >
            {PositionRow}
          </FixedSizeList>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-text-secondary opacity-60">
            <FileText size={24} className="mb-1.5" />
            <p className="text-xs">Không có lệnh đang mở.</p>
          </div>
        )}
      </div>
    </div>
  );
};
