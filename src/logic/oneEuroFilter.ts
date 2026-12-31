/**
 * One Euro Filter (1€ Filter) — ultra düşük gecikmeli uyarlanabilir sinyal filtresi.
 * Yavaş hareketlerde titremeyi tamamen bastırır, hızlı hareketlerde gecikmeyi neredeyse sıfıra indirir.
 */

class LowPassFilter {
  private y: number | null = null;
  private s: number | null = null;

  filter(value: number, alpha: number): number {
    if (this.s === null || this.y === null) {
      this.s = value;
    } else {
      this.s = alpha * value + (1 - alpha) * this.s;
    }
    this.y = value;
    return this.s;
  }

  hasLast(): boolean {
    return this.s !== null;
  }

  lastValue(): number {
    return this.y ?? 0;
  }

  reset(): void {
    this.y = null;
    this.s = null;
  }
}

export class OneEuroFilter {
  private readonly xFilter = new LowPassFilter();
  private readonly dxFilter = new LowPassFilter();
  private lastTimeMs: number | null = null;

  private minCutoff: number;
  private beta: number;
  private readonly dCutoff: number;

  constructor(minCutoff = 1.6, beta = 0.045, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  setParams(minCutoff: number, beta: number): void {
    this.minCutoff = minCutoff;
    this.beta = beta;
  }

  private alpha(cutoff: number, dtSec: number): number {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dtSec);
  }

  filter(value: number, timestampMs: number): number {
    if (this.lastTimeMs === null) {
      this.lastTimeMs = timestampMs;
      this.dxFilter.filter(0, 1);
      return this.xFilter.filter(value, 1);
    }

    const dtSec = Math.max(0.001, Math.min(0.2, (timestampMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = timestampMs;

    const dx = this.xFilter.hasLast()
      ? (value - this.xFilter.lastValue()) / dtSec
      : 0;
    const edx = this.dxFilter.filter(dx, this.alpha(this.dCutoff, dtSec));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilter.filter(value, this.alpha(cutoff, dtSec));
  }

  reset(): void {
    this.xFilter.reset();
    this.dxFilter.reset();
    this.lastTimeMs = null;
  }
}

export class OneEuroPointFilter {
  private readonly fx: OneEuroFilter;
  private readonly fy: OneEuroFilter;
  private lastX = 0;
  private lastY = 0;
  private lastTimeMs: number | null = null;

  constructor(minCutoff = 1.6, beta = 0.045) {
    this.fx = new OneEuroFilter(minCutoff, beta);
    this.fy = new OneEuroFilter(minCutoff, beta);
  }

  setParams(minCutoff: number, beta: number): void {
    this.fx.setParams(minCutoff, beta);
    this.fy.setParams(minCutoff, beta);
  }

  /** Filtreleme + hızlı harekette mikro ileri tahmin (latency compensation) */
  filter(
    x: number,
    y: number,
    timestampMs: number,
    leadSec = 0,
  ): { x: number; y: number; vx: number; vy: number } {
    const sx = this.fx.filter(x, timestampMs);
    const sy = this.fy.filter(y, timestampMs);

    let vx = 0;
    let vy = 0;
    if (this.lastTimeMs !== null) {
      const dtSec = Math.max(0.004, Math.min(0.15, (timestampMs - this.lastTimeMs) / 1000));
      vx = (sx - this.lastX) / dtSec;
      vy = (sy - this.lastY) / dtSec;
    }

    this.lastX = sx;
    this.lastY = sy;
    this.lastTimeMs = timestampMs;

    if (leadSec > 0) {
      const speed = Math.hypot(vx, vy);
      // Sadece belirgin hızlı hareketlerde minimal ileri tahmin uygula (titremeyi önle)
      const factor = speed > 0.35 ? Math.min(1, (speed - 0.35) / 1.4) : 0;
      const clampedX = Math.max(0, Math.min(1, sx + vx * leadSec * factor));
      const clampedY = Math.max(0, Math.min(1, sy + vy * leadSec * factor));
      return { x: clampedX, y: clampedY, vx, vy };
    }

    return { x: sx, y: sy, vx, vy };
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
    this.lastTimeMs = null;
  }
}
