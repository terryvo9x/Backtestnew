import React, { useState, useRef, useEffect } from 'react';
import { useReplayStore } from '../store/replayStore';
import { useChartStore } from '../store/chartStore';
import { useTradeStore, OrderMode } from '../store/tradeStore';
import { useDatasetStore } from '../store/datasetStore';
import { useThemeStore } from '../store/themeStore';
import { TIMEFRAMES, formatPrice, getPricePrecision } from '../../data/timeframeUtils';
import {
  Upload,
  Database,
  Settings,
  Layers,
  Zap,
  X,
  Camera,
  Sun,
  Moon,
  Shuffle,
  ChevronDown,
  Plus,
  MoreHorizontal,
} from 'lucide-react';
import { SettingsModal } from './SettingsModal';
import { IndicatorModal } from './IndicatorModal';
import { TradeModal } from './TradeModal';

export const TopBar: React.FC = () => {
  const { isPlaying, tradeAmount, candles, currentIndex } = useReplayStore();
  const {
    timeframe,
    setTimeframe,
    showEMA,
    selectedDrawingId,
    drawings,
    setTradeModal,
    showToast,
  } = useChartStore();
  const { openPosition } = useTradeStore();
  const { isDarkMode, toggleTheme } = useThemeStore();
  const {
    datasets,
    activeDatasetId,
    selectDataset,
    setIsDatasetModalOpen,
    startRandomDrill,
    importCSVFiles,
  } = useDatasetStore();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isIndicatorsOpen, setIsIndicatorsOpen] = useState(false);
  const [isQuickTradeOpen, setIsQuickTradeOpen] = useState(false);
  const [isSymbolMenuOpen, setIsSymbolMenuOpen] = useState(false);
  const [isTfMenuOpen, setIsTfMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  const symbolMenuRef = useRef<HTMLDivElement>(null);
  const tfMenuRef = useRef<HTMLDivElement>(null);
  const quickTradeRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const mobileFileInputRef = useRef<HTMLInputElement>(null);

  const activeDataset = datasets.find((d) => d.id === activeDatasetId);
  const currentCandle = candles[currentIndex];
  const precision = currentCandle ? getPricePrecision(currentCandle.close) : 2;

  const [orderMode, setOrderMode] = useState<OrderMode>('MARKET');
  const [quickTradeData, setQuickTradeData] = useState({
    entry: 0,
    sl: '',
    tp: '',
    risk: tradeAmount,
  });

  useEffect(() => {
    if (isQuickTradeOpen && currentCandle) {
      setQuickTradeData((prev) => ({
        ...prev,
        entry: currentCandle.close,
        risk: tradeAmount,
      }));
    }
  }, [isQuickTradeOpen, currentCandle, tradeAmount]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (symbolMenuRef.current && !symbolMenuRef.current.contains(target)) {
        setIsSymbolMenuOpen(false);
      }
      if (tfMenuRef.current && !tfMenuRef.current.contains(target)) {
        setIsTfMenuOpen(false);
      }
      if (quickTradeRef.current && !quickTradeRef.current.contains(target)) {
        setIsQuickTradeOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleQuickTrade = (type: 'BUY' | 'SELL') => {
    if (!currentCandle) {
      showToast('Chưa có dữ liệu nến để vào lệnh.', 'error');
      return;
    }
    const entryPrice = orderMode === 'MARKET' ? currentCandle.close : Number(quickTradeData.entry);
    const slVal = quickTradeData.sl ? Number(quickTradeData.sl) : undefined;
    const tpVal = quickTradeData.tp ? Number(quickTradeData.tp) : undefined;
    const riskVal = Math.max(1, Number(quickTradeData.risk) || tradeAmount);

    if (!isFinite(entryPrice) || entryPrice <= 0) {
      showToast('Giá vào lệnh không hợp lệ.', 'error');
      return;
    }

    openPosition({
      symbol: activeDataset?.symbol || 'CUSTOM',
      type,
      mode: orderMode,
      entryPrice,
      entryTime: currentCandle.time,
      size: riskVal,
      sl: slVal && slVal > 0 ? slVal : undefined,
      tp: tpVal && tpVal > 0 ? tpVal : undefined,
    });
    showToast(
      `Đã đặt ${type} ${orderMode} @ ${formatPrice(entryPrice, precision)}`,
      'success'
    );
    setIsQuickTradeOpen(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await importCSVFiles(files);
    e.target.value = '';
  };

  const handleQuickTradeClick = () => {
    if (selectedDrawingId) {
      const drawing = drawings.find((d) => d.id === selectedDrawingId);
      if (drawing && (drawing.type === 'long' || drawing.type === 'short')) {
        setTradeModal({
          isOpen: true,
          type: drawing.type === 'long' ? 'BUY' : 'SELL',
          entry: drawing.points[0].price!,
          tp: drawing.points[2].price!,
          sl: drawing.points[3].price!,
        });
        return;
      }
    }
    setIsQuickTradeOpen((prev) => !prev);
  };

  return (
    <header className="h-[44px] md:h-[40px] border-b border-border bg-bg-primary flex items-center px-2 md:px-2.5 justify-between select-none relative z-[70] shrink-0">
      {/* Left & Center Toolbar */}
      <div className="flex items-center gap-1 min-w-0">
        {/* Brand */}
        <button
          onClick={() => setIsDatasetModalOpen(true)}
          className="flex items-center gap-2 mr-0.5 md:mr-2 px-1 py-1 rounded hover:bg-bg-elevated transition-colors whitespace-nowrap shrink-0"
          title="Quản lý dữ liệu CSV"
        >
          <span className="w-6 h-6 bg-accent rounded-md flex items-center justify-center text-white font-bold text-[10px] tracking-tight">
            TR
          </span>
          <span className="font-semibold text-[13px] text-text-primary hidden lg:inline tracking-tight">
            TradeReplay
          </span>
        </button>

        {/* Symbol Selector Dropdown */}
        <div className="relative shrink-0" ref={symbolMenuRef}>
          <button
            onClick={() => setIsSymbolMenuOpen((prev) => !prev)}
            className="flex items-center h-8 md:h-7 px-1.5 md:px-2 hover:bg-bg-elevated rounded-md gap-1 md:gap-1.5 transition-colors whitespace-nowrap"
            title="Chọn cặp tiền hoặc nạp file CSV"
          >
            <span className="text-xs font-bold text-text-primary font-mono max-w-[78px] md:max-w-none truncate">
              {activeDataset?.symbol || 'CSV'}
            </span>
            <ChevronDown size={12} className="text-text-secondary shrink-0" />
          </button>

          {isSymbolMenuOpen && (
            <div className="absolute top-full left-0 mt-1.5 w-60 bg-bg-secondary border border-border rounded-lg shadow-xl z-[150] p-1.5 flex flex-col gap-1">
              <div className="px-2 py-1 text-[11px] font-medium text-text-secondary">
                Danh sách cặp tiền ({datasets.length})
              </div>

              {datasets.length === 0 ? (
                <div className="px-2 py-3 text-center text-[11px] text-text-secondary">
                  Chưa có file CSV nào
                </div>
              ) : (
                <div className="max-h-52 overflow-y-auto space-y-0.5">
                  {datasets.map((ds) => (
                    <button
                      key={ds.id}
                      onClick={() => {
                        selectDataset(ds.id);
                        setIsSymbolMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 md:py-1.5 rounded-md text-left text-xs transition-colors ${
                        ds.id === activeDatasetId
                          ? 'bg-accent text-white font-semibold'
                          : 'text-text-primary hover:bg-bg-elevated'
                      }`}
                    >
                      <span className="font-mono">{ds.symbol}</span>
                      <span className="text-[10px] opacity-75 tabular-nums">
                        {ds.baseTimeframe || '1m'} · {ds.candles.length.toLocaleString()}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="h-px bg-border my-0.5" />

              <button
                onClick={() => {
                  setIsSymbolMenuOpen(false);
                  setIsDatasetModalOpen(true);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 md:py-1.5 rounded-md text-xs font-medium text-accent hover:bg-accent/10 transition-colors"
              >
                <Plus size={13} />
                <span>Nạp file CSV / Quản lý</span>
              </button>
            </div>
          )}
        </div>

        <div className="h-4 w-px bg-border mx-0.5 md:mx-1 shrink-0" />

        {/* Mobile Timeframe Dropdown */}
        <div className="relative md:hidden shrink-0" ref={tfMenuRef}>
          <button
            onClick={() => setIsTfMenuOpen((v) => !v)}
            className="flex items-center h-8 px-2 bg-accent/12 text-accent rounded-md text-xs font-semibold gap-1"
            title="Chọn khung thời gian"
          >
            <span>{timeframe}</span>
            <ChevronDown size={12} />
          </button>

          {isTfMenuOpen && (
            <div className="absolute top-full left-0 mt-1.5 w-52 bg-bg-secondary border border-border rounded-lg shadow-xl z-[150] p-2">
              <div className="grid grid-cols-4 gap-1.5">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    onClick={() => {
                      setTimeframe(tf);
                      setIsTfMenuOpen(false);
                    }}
                    className={`h-9 rounded-md text-xs font-semibold transition-colors ${
                      timeframe === tf
                        ? 'bg-accent text-white'
                        : 'bg-bg-primary text-text-primary border border-border'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Desktop Timeframe Strip */}
        <div className="hidden md:flex items-center gap-0.5 shrink-0">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`h-7 px-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                timeframe === tf
                  ? 'bg-accent/15 text-accent font-semibold'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-elevated'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="h-4 w-px bg-border mx-0.5 md:mx-1 hidden md:block shrink-0" />

        {/* Random Drill Button (desktop) */}
        <button
          onClick={() => startRandomDrill()}
          className="hidden md:flex h-7 px-2.5 bg-accent/10 hover:bg-accent/20 text-accent rounded-md text-[11px] font-semibold items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          title="Tạo bài tập ngẫu nhiên ~200 nến H1 [Phím R]"
        >
          <Shuffle size={13} />
          <span className="hidden lg:inline">Bài tập ngẫu nhiên</span>
        </button>

        <div className="h-4 w-px bg-border mx-1 hidden md:block shrink-0" />

        {/* Indicators (desktop) */}
        <button
          onClick={() => setIsIndicatorsOpen(true)}
          className={`hidden md:flex h-7 px-2 text-[11px] font-medium gap-1.5 rounded-md transition-colors items-center whitespace-nowrap shrink-0 ${
            showEMA
              ? 'bg-accent/10 text-accent'
              : 'text-text-secondary hover:text-text-primary hover:bg-bg-elevated'
          }`}
          title="Chỉ báo"
        >
          <Layers size={14} />
          <span className="hidden lg:inline">Chỉ báo</span>
        </button>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Quick Trade (always visible — centered sheet on mobile) */}
        <div className="relative shrink-0" ref={quickTradeRef}>
          <button
            onClick={handleQuickTradeClick}
            className={`h-8 md:h-7 px-2 text-[11px] font-semibold gap-1 rounded-md transition-colors flex items-center whitespace-nowrap ${
              isQuickTradeOpen
                ? 'bg-accent text-white'
                : 'bg-accent/10 md:bg-transparent text-accent md:text-text-secondary hover:text-text-primary hover:bg-bg-elevated'
            }`}
            title="Vào lệnh nhanh (Market / Limit)"
          >
            <Zap size={14} />
            <span className="hidden lg:inline">Vào lệnh</span>
          </button>

          {isQuickTradeOpen && (
            <div className="fixed md:absolute top-14 md:top-full left-1/2 md:left-auto right-auto md:right-0 -translate-x-1/2 md:translate-x-0 mt-0 md:mt-1.5 w-[min(92vw,288px)] md:w-64 bg-bg-secondary border border-border rounded-xl md:rounded-lg shadow-2xl z-[160] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-primary">
                  Đặt lệnh nhanh · {activeDataset?.symbol || 'CSV'}
                </span>
                <button
                  onClick={() => setIsQuickTradeOpen(false)}
                  className="text-text-secondary hover:text-text-primary p-1"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Order mode switch */}
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-bg-primary rounded-md border border-border">
                <button
                  onClick={() => setOrderMode('MARKET')}
                  className={`py-1.5 md:py-1 text-[11px] font-medium rounded transition-colors ${
                    orderMode === 'MARKET'
                      ? 'bg-bg-elevated text-text-primary font-semibold'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Market
                </button>
                <button
                  onClick={() => setOrderMode('LIMIT')}
                  className={`py-1.5 md:py-1 text-[11px] font-medium rounded transition-colors ${
                    orderMode === 'LIMIT'
                      ? 'bg-bg-elevated text-text-primary font-semibold'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Limit
                </button>
              </div>

              <div className="flex flex-col gap-2 text-xs md:text-[11px]">
                <label className="flex items-center justify-between gap-2">
                  <span className="text-text-secondary">Rủi ro ($)</span>
                  <input
                    type="number"
                    min={1}
                    value={quickTradeData.risk}
                    onChange={(e) =>
                      setQuickTradeData((prev) => ({ ...prev, risk: Number(e.target.value) }))
                    }
                    className="bg-bg-primary border border-border rounded px-2 py-1.5 md:py-1 text-base md:text-[11px] w-32 md:w-28 outline-none text-text-primary font-mono tabular-nums focus:border-accent"
                  />
                </label>

                <label className="flex items-center justify-between gap-2">
                  <span className="text-text-secondary">Giá vào</span>
                  <input
                    type="number"
                    step="any"
                    disabled={orderMode === 'MARKET'}
                    value={orderMode === 'MARKET' ? currentCandle?.close ?? 0 : quickTradeData.entry}
                    onChange={(e) =>
                      setQuickTradeData((prev) => ({ ...prev, entry: Number(e.target.value) }))
                    }
                    className="bg-bg-primary border border-border rounded px-2 py-1.5 md:py-1 text-base md:text-[11px] w-32 md:w-28 outline-none text-text-primary font-mono tabular-nums focus:border-accent disabled:opacity-60"
                  />
                </label>

                <label className="flex items-center justify-between gap-2">
                  <span className="text-bear">Stop Loss</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="Tùy chọn"
                    value={quickTradeData.sl}
                    onChange={(e) =>
                      setQuickTradeData((prev) => ({ ...prev, sl: e.target.value }))
                    }
                    className="bg-bg-primary border border-border rounded px-2 py-1.5 md:py-1 text-base md:text-[11px] w-32 md:w-28 outline-none text-bear font-mono tabular-nums focus:border-bear"
                  />
                </label>

                <label className="flex items-center justify-between gap-2">
                  <span className="text-bull">Take Profit</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="Tùy chọn"
                    value={quickTradeData.tp}
                    onChange={(e) =>
                      setQuickTradeData((prev) => ({ ...prev, tp: e.target.value }))
                    }
                    className="bg-bg-primary border border-border rounded px-2 py-1.5 md:py-1 text-base md:text-[11px] w-32 md:w-28 outline-none text-bull font-mono tabular-nums focus:border-bull"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => handleQuickTrade('BUY')}
                  className="bg-bull hover:opacity-90 text-white font-semibold py-2.5 md:py-2 rounded-md text-xs transition-opacity"
                >
                  Buy
                </button>
                <button
                  onClick={() => handleQuickTrade('SELL')}
                  className="bg-bear hover:opacity-90 text-white font-semibold py-2.5 md:py-2 rounded-md text-xs transition-opacity"
                >
                  Sell
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mobile Shuffle */}
        <button
          onClick={() => startRandomDrill()}
          className="md:hidden tv-button h-8 w-8 text-accent"
          title="Bài tập ngẫu nhiên"
        >
          <Shuffle size={15} />
        </button>

        {/* Desktop controls */}
        <label
          className="hidden md:flex tv-button h-7 px-2 text-[11px] font-medium gap-1.5 cursor-pointer whitespace-nowrap"
          title="Nạp nhiều file CSV cùng lúc"
        >
          <Upload size={14} />
          <span className="hidden xl:inline">Nạp CSV</span>
          <input type="file" multiple accept=".csv" className="hidden" onChange={handleFileUpload} />
        </label>

        <button
          onClick={() => setIsDatasetModalOpen(true)}
          className="hidden md:flex tv-button h-7 px-2 text-[11px] font-medium gap-1.5 whitespace-nowrap"
          title="Quản lý danh sách file CSV"
        >
          <Database size={14} />
          <span className="hidden xl:inline tabular-nums">Dữ liệu ({datasets.length})</span>
        </button>

        <button
          onClick={() => window.dispatchEvent(new CustomEvent('trigger-screenshot'))}
          className="hidden md:flex tv-button h-7 w-7"
          title="Chụp ảnh biểu đồ (PNG)"
        >
          <Camera size={14} />
        </button>

        <button
          onClick={() => setIsSettingsOpen(true)}
          className="hidden md:flex tv-button h-7 w-7"
          title="Cài đặt màu sắc biểu đồ"
        >
          <Settings size={14} />
        </button>

        <button
          onClick={toggleTheme}
          className="tv-button h-8 w-8 md:h-7 md:w-7"
          title={isDarkMode ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
        >
          {isDarkMode ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        {/* Mobile More Menu */}
        <div className="relative md:hidden" ref={moreMenuRef}>
          <button
            onClick={() => setIsMoreMenuOpen((v) => !v)}
            className="tv-button h-8 w-8"
            aria-label="Thêm tùy chọn"
          >
            <MoreHorizontal size={16} />
          </button>

          <input
            ref={mobileFileInputRef}
            type="file"
            multiple
            accept=".csv,.txt"
            className="hidden"
            onChange={handleFileUpload}
          />

          {isMoreMenuOpen && (
            <div className="absolute top-full right-0 mt-1.5 w-52 bg-bg-secondary border border-border rounded-lg shadow-2xl z-[160] py-1 text-xs">
              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  mobileFileInputRef.current?.click();
                }}
                className="w-full px-3 py-2.5 flex items-center gap-2.5 text-text-primary hover:bg-bg-elevated"
              >
                <Upload size={14} className="text-accent" />
                <span>Nạp file CSV</span>
              </button>
              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  setIsDatasetModalOpen(true);
                }}
                className="w-full px-3 py-2.5 flex items-center gap-2.5 text-text-primary hover:bg-bg-elevated"
              >
                <Database size={14} />
                <span>Quản lý CSV ({datasets.length})</span>
              </button>
              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  setIsIndicatorsOpen(true);
                }}
                className="w-full px-3 py-2.5 flex items-center gap-2.5 text-text-primary hover:bg-bg-elevated"
              >
                <Layers size={14} className={showEMA ? 'text-accent' : ''} />
                <span>Chỉ báo (EMA 20)</span>
              </button>
              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  window.dispatchEvent(new CustomEvent('trigger-screenshot'));
                }}
                className="w-full px-3 py-2.5 flex items-center gap-2.5 text-text-primary hover:bg-bg-elevated"
              >
                <Camera size={14} />
                <span>Chụp ảnh biểu đồ</span>
              </button>
              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  setIsSettingsOpen(true);
                }}
                className="w-full px-3 py-2.5 flex items-center gap-2.5 text-text-primary hover:bg-bg-elevated"
              >
                <Settings size={14} />
                <span>Cài đặt màu sắc</span>
              </button>
            </div>
          )}
        </div>

        <div className="h-4 w-px bg-border mx-0.5 hidden md:block" />

        <span
          className={`text-[11px] font-medium px-1.5 whitespace-nowrap hidden sm:inline ${
            isPlaying ? 'text-bull' : 'text-text-secondary'
          }`}
        >
          {isPlaying ? 'Đang chạy' : 'Tạm dừng'}
        </span>
      </div>

      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <IndicatorModal isOpen={isIndicatorsOpen} onClose={() => setIsIndicatorsOpen(false)} />
      <TradeModal />
    </header>
  );
};
