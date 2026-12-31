/** Kinetik Çizim Canvas — Hızlı Glow Strokes, Mandala Simetri, Silgi ve PNG Export */
import { Config } from '../config';

export class KineticCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly lastPositions = new Map<number, [number, number]>();

  constructor(width: number, height: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas bağlamı oluşturulamadı.');
    }
    this.ctx = ctx;
  }

  resize(width: number, height: number): void {
    if (this.canvas.width === width && this.canvas.height === height) return;
    const backup = document.createElement('canvas');
    backup.width = this.canvas.width;
    backup.height = this.canvas.height;
    const backupCtx = backup.getContext('2d');
    if (backupCtx) {
      backupCtx.drawImage(this.canvas, 0, 0);
    }

    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx.drawImage(backup, 0, 0, width, height);
    this.lastPositions.clear();
  }

  /** shadowBlur yerine çok katmanlı hızlı optik glow çizimi */
  drawLine(
    handId: number,
    x: number,
    y: number,
    depth: number,
    color: string,
    baseBrushSize: number,
  ): void {
    const thickness = this.computeThickness(depth, baseBrushSize);
    const prev = this.lastPositions.get(handId);

    if (prev) {
      const [prevX, prevY] = prev;
      this.strokeGlowSegment(prevX, prevY, x, y, thickness, color);
    }

    this.lastPositions.set(handId, [x, y]);
  }

  /** Mandala Modu: N-eksenli radyal ayna simetrisi ile kutsal geometri çizimi */
  drawMandalaLine(
    handId: number,
    x: number,
    y: number,
    depth: number,
    color: string,
    baseBrushSize: number,
    symmetryOrder: number,
  ): void {
    const thickness = this.computeThickness(depth, baseBrushSize) * 0.85;
    const prev = this.lastPositions.get(handId);

    if (prev) {
      const [prevX, prevY] = prev;
      const cx = this.canvas.width * 0.5;
      const cy = this.canvas.height * 0.5;
      const dx1 = prevX - cx;
      const dy1 = prevY - cy;
      const dx2 = x - cx;
      const dy2 = y - cy;
      const step = (Math.PI * 2) / symmetryOrder;

      const ctx = this.ctx;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'source-over';

      // Tek seferde tüm simetri eksenlerinin yolunu kur -> 10x daha hızlı!
      const buildSymmetryPath = () => {
        ctx.beginPath();
        for (let i = 0; i < symmetryOrder; i++) {
          const ang = i * step;
          const c = Math.cos(ang);
          const s = Math.sin(ang);

          // Ana kol
          ctx.moveTo(cx + dx1 * c - dy1 * s, cy + dx1 * s + dy1 * c);
          ctx.lineTo(cx + dx2 * c - dy2 * s, cy + dx2 * s + dy2 * c);

          // Ayna kolu (kaleydoskop etkisi)
          const mx1 = -dx1;
          const mx2 = -dx2;
          ctx.moveTo(cx + mx1 * c - dy1 * s, cy + mx1 * s + dy1 * c);
          ctx.lineTo(cx + mx2 * c - dy2 * s, cy + mx2 * s + dy2 * c);
        }
      };

      buildSymmetryPath();
      ctx.globalAlpha = 0.24;
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness * 2.4;
      ctx.stroke();

      buildSymmetryPath();
      ctx.globalAlpha = 0.96;
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      ctx.stroke();

      ctx.restore();
    }

    this.lastPositions.set(handId, [x, y]);
  }

  private strokeGlowSegment(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness: number,
    color: string,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);

    // Dış yumuşak hale (GPU dostu, zero shadowBlur)
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness * 2.4;
    ctx.stroke();

    // Orta doygun çizgi
    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.stroke();

    ctx.restore();
  }

  eraseAt(x: number, y: number, radius: number = Config.DEFAULT_ERASER_RADIUS): void {
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'destination-out';
    const grad = this.ctx.createRadialGradient(x, y, radius * 0.25, x, y, radius);
    grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    this.ctx.fillStyle = grad;
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.restore();
  }

  clearHand(handId: number): void {
    this.lastPositions.delete(handId);
  }

  clearAll(): void {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.lastPositions.clear();
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  exportPNG(includeDarkBackdrop: boolean = true): string {
    const out = document.createElement('canvas');
    out.width = this.canvas.width;
    out.height = this.canvas.height;
    const outCtx = out.getContext('2d');
    if (outCtx) {
      if (includeDarkBackdrop) {
        outCtx.fillStyle = Config.CANVAS_BG;
        outCtx.fillRect(0, 0, out.width, out.height);
      }
      outCtx.drawImage(this.canvas, 0, 0);
    }

    const dataUrl = out.toDataURL('image/png');
    const link = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    link.download = `kinetik-art-${stamp}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return link.download;
  }

  private computeThickness(depth: number, baseSize: number): number {
    const normalized = Math.min(1, Math.max(0, (depth + 0.14) / 0.2));
    const depthFactor = 0.72 + (1 - normalized) * 0.65;
    return Math.max(
      Config.LINE_THICKNESS_MIN,
      Math.min(Config.LINE_THICKNESS_MAX, baseSize * depthFactor),
    );
  }
}
