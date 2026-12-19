export interface ScaleConfig {
  width: number;
  height: number;
  paddingTop: number;
  paddingBottom: number;
  priceRange: { min: number; max: number };
  candleWidth: number;
  offsetX: number;
  offsetY: number;
  rightIndex: number;
  chartWidth: number;
  chartHeight: number;
  precision: number;
}

export class ScaleManager {
  private config: ScaleConfig;

  constructor(config: ScaleConfig) {
    this.config = config;
  }

  public get chartWidth(): number {
    return this.config.chartWidth;
  }

  public get chartHeight(): number {
    return this.config.chartHeight;
  }

  public get width(): number {
    return this.config.width;
  }

  public get height(): number {
    return this.config.height;
  }

  public get precision(): number {
    return this.config.precision;
  }

  public getX(index: number): number {
    return index * this.config.candleWidth - this.config.offsetX;
  }

  public getY(price: number): number {
    const { min, max } = this.config.priceRange;
    const range = max - min || 1;
    const usableHeight = Math.max(1, this.config.height - this.config.paddingTop - this.config.paddingBottom);
    const y = this.config.height - this.config.paddingBottom - ((price - min) / range) * usableHeight;
    return y + this.config.offsetY;
  }

  public getPrice(y: number): number {
    const { min, max } = this.config.priceRange;
    const range = max - min || 1;
    const usableHeight = Math.max(1, this.config.height - this.config.paddingTop - this.config.paddingBottom);
    const relativeY = this.config.height - this.config.paddingBottom - (y - this.config.offsetY);
    const price = min + (relativeY / usableHeight) * range;
    const factor = Math.pow(10, Math.max(0, Math.min(8, this.config.precision)));
    return Math.round(price * factor) / factor;
  }

  public getIndex(x: number): number {
    const cw = Math.max(0.01, this.config.candleWidth);
    return Math.floor((x + this.config.offsetX) / cw);
  }

  public getFractionalIndex(x: number): number {
    const cw = Math.max(0.01, this.config.candleWidth);
    return (x + this.config.offsetX) / cw;
  }

  public updateConfig(config: Partial<ScaleConfig>) {
    Object.assign(this.config, config);
  }
}
