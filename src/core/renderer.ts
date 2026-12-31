/** Ultra Hızlı Katmanlı Sahne Motoru — Zero shadowBlur, Additive Optical Glow */
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { Config } from '../config';
import type {
  AppMode,
  BackdropMode,
  DrumPad,
  FieldParticle,
  HandGestureState,
  HarmonicString,
  ShockwaveRipple,
  StringParticle,
  TrailPoint,
  VideoRect,
} from '../types';
import type { DraftString } from './stringInstrument';

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  video: HTMLVideoElement | null;
  videoRect: VideoRect;
  drawingCanvas: HTMLCanvasElement;
  hands: NormalizedLandmark[][];
  gestures: HandGestureState[];
  strings: HarmonicString[];
  draftStrings: DraftString[];
  drumPads: DrumPad[];
  drumRipples: ShockwaveRipple[];
  drumPulse: number;
  fieldParticles: FieldParticle[];
  particles: StringParticle[];
  ripples: ShockwaveRipple[];
  trails: TrailPoint[];
  spectrum: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
  mode: AppMode;
  symmetryOrder: number;
  backdropMode: BackdropMode;
  brushSize: number;
  eraserRadius: number;
  activeColor: string;
  secondaryColor: string;
}

export class Renderer {
  // Zero-allocation yeniden kullanılabilir el eklem tamponları
  private readonly ptsX = new Float32Array(21);
  private readonly ptsY = new Float32Array(21);

  render(params: RenderFrameParams): void {
    const {
      ctx,
      video,
      videoRect,
      drawingCanvas,
      hands,
      gestures,
      strings,
      draftStrings,
      drumPads,
      drumRipples,
      drumPulse,
      fieldParticles,
      particles,
      ripples,
      trails,
      spectrum,
      width,
      height,
      mode,
      symmetryOrder,
      backdropMode,
      brushSize,
      eraserRadius,
      activeColor,
      secondaryColor,
    } = params;

    // 1. Arkaplan (opak -> alpha:false context için maksimum hız)
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = Config.CANVAS_BG;
    ctx.fillRect(0, 0, width, height);

    if (video && video.readyState >= 2 && backdropMode !== 'void') {
      ctx.save();
      ctx.globalAlpha = backdropMode === 'camera' ? 0.65 : 0.22;
      // Ayna efektli, en-boy oranı %100 korunan kamera çizimi
      ctx.translate(videoRect.x + videoRect.w, videoRect.y);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, videoRect.w, videoRect.h);
      ctx.restore();
    }

    // Ritim bas vuruşunda ince ortam parlaması
    if (drumPulse > 0.02 && mode === 'rhythm') {
      ctx.fillStyle = `rgba(245, 185, 66, ${drumPulse * 0.075})`;
      ctx.fillRect(0, 0, width, height);
    }

    // Mod rehber çizgileri
    if (mode === 'mandala') {
      this.drawMandalaAxes(ctx, width, height, symmetryOrder);
    } else if (backdropMode === 'void' || mode === 'music' || mode === 'rhythm') {
      this.drawSpatialGrid(ctx, width, height, backdropMode === 'void' ? 0.07 : 0.035);
    }

    // 2. Canlı ses spektrumu
    this.drawSpectrum(
      ctx,
      spectrum,
      width,
      height,
      mode === 'music' || mode === 'rhythm' ? 0.55 : 0.22,
    );

    // 3. Kinetik / Mandala çizim katmanı
    if (mode === 'draw' || mode === 'mandala') {
      ctx.globalAlpha = 1;
      ctx.drawImage(drawingCanvas, 0, 0, width, height);
    } else if (mode === 'music') {
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.drawImage(drawingCanvas, 0, 0, width, height);
      ctx.restore();
    }

    // 4. Mod katmanı
    if (mode === 'music') {
      for (let i = 0; i < ripples.length; i++) this.drawRipple(ctx, ripples[i]);
      for (let i = 0; i < strings.length; i++) this.drawHarmonicString(ctx, strings[i]);
      for (let i = 0; i < draftStrings.length; i++) this.drawDraftString(ctx, draftStrings[i]);
      for (let i = 0; i < particles.length; i++) this.drawSpark(ctx, particles[i]);
    } else if (mode === 'rhythm') {
      for (let i = 0; i < drumRipples.length; i++) this.drawRipple(ctx, drumRipples[i]);
      this.drawDrumPads(ctx, drumPads, width, height);
    } else if (mode === 'particles') {
      this.drawParticleField(ctx, fieldParticles, activeColor, secondaryColor);
    }

    // 5. Parmak ucu enerji izi
    this.drawTrails(ctx, trails);

    // 6. El iskeletleri (videoRect ile piksel hassasiyetinde hizalı)
    for (let i = 0; i < hands.length; i++) {
      const color = i === 0 ? activeColor : secondaryColor;
      this.drawHandSkeleton(ctx, hands[i], videoRect, color);
    }

    // 7. Jest göstergeleri
    for (let i = 0; i < gestures.length; i++) {
      const g = gestures[i];
      const color = i === 0 ? activeColor : secondaryColor;
      this.drawGestureAffordance(ctx, g, videoRect, mode, brushSize, eraserRadius, color);
    }
  }

  private drawMandalaAxes(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    symmetryOrder: number,
  ): void {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const radius = Math.hypot(width, height) * 0.55;
    const step = (Math.PI * 2) / symmetryOrder;

    ctx.save();
    ctx.strokeStyle = 'rgba(245, 185, 66, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < symmetryOrder; i++) {
      const ang = i * step;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    const rUnit = Math.min(width, height) * 0.18;
    ctx.beginPath();
    ctx.arc(cx, cy, rUnit, 0, Math.PI * 2);
    ctx.moveTo(cx + rUnit * 2, cy);
    ctx.arc(cx, cy, rUnit * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawSpatialGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    alpha: number,
  ): void {
    const step = 72;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = step; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawSpectrum(
    ctx: CanvasRenderingContext2D,
    spectrum: Uint8Array<ArrayBuffer>,
    width: number,
    height: number,
    maxAlpha: number,
  ): void {
    let sum = 0;
    const len = spectrum.length;
    for (let i = 0; i < len; i++) sum += spectrum[i];
    if (sum < 8) return;

    const bars = Math.min(44, len);
    const gap = width / bars;
    ctx.save();
    ctx.fillStyle = `rgba(245, 185, 66, ${maxAlpha * 0.55})`;
    for (let i = 0; i < bars; i++) {
      const val = spectrum[i] / 255;
      if (val < 0.03) continue;
      const barH = val * val * height * 0.16;
      ctx.globalAlpha = maxAlpha * (0.25 + val * 0.75);
      ctx.fillRect(i * gap + gap * 0.2, height - barH, Math.max(2, gap * 0.6), barH);
    }
    ctx.restore();
  }

  private drawHarmonicString(
    ctx: CanvasRenderingContext2D,
    s: HarmonicString,
  ): void {
    const dx = s.p2.x - s.p1.x;
    const dy = s.p2.y - s.p1.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const segments = s.amplitude > 0.2 ? 28 : 1;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const buildWavePath = () => {
      ctx.beginPath();
      if (segments === 1) {
        ctx.moveTo(s.p1.x, s.p1.y);
        ctx.lineTo(s.p2.x, s.p2.y);
        return;
      }
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const env = Math.sin(t * Math.PI);
        const harmonic =
          Math.sin(s.phase) * env +
          Math.sin(s.phase * 2.04) * Math.sin(t * Math.PI * 2) * 0.26;
        const disp = s.amplitude * harmonic * (1 - Math.abs(t - s.pluckRatio) * 0.4);
        const x = s.p1.x + dx * t + nx * disp;
        const y = s.p1.y + dy * t + ny * disp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    };

    // Hızlı çok katmanlı optik hale (zero shadowBlur)
    ctx.globalCompositeOperation = 'lighter';
    buildWavePath();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 8 + s.energy * 16;
    ctx.globalAlpha = 0.14 + s.energy * 0.26;
    ctx.stroke();

    buildWavePath();
    ctx.lineWidth = 3.5 + s.energy * 5;
    ctx.globalAlpha = 0.35 + s.energy * 0.45;
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    buildWavePath();
    ctx.globalAlpha = 0.96;
    ctx.lineWidth = s.isSelected ? 3.2 : 1.7 + s.energy * 1.4;
    ctx.strokeStyle = s.energy > 0.45 || s.isSelected ? '#ffffff' : s.color;
    ctx.stroke();

    // Uç nokta tutamaçları
    const handleR = s.isSelected ? 9 : 6;
    for (const pt of [s.p1, s.p2]) {
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = '#090b10';
      ctx.strokeStyle = s.isSelected ? '#ffffff' : s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, handleR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Nota etiketi
    const midX = (s.p1.x + s.p2.x) * 0.5 + nx * 16;
    const midY = (s.p1.y + s.p2.y) * 0.5 + ny * 16;
    ctx.globalAlpha = 0.65 + s.energy * 0.35;
    ctx.fillStyle = s.energy > 0.5 ? '#ffffff' : s.color;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.noteName, midX, midY);

    ctx.restore();
  }

  private drawDraftString(ctx: CanvasRenderingContext2D, draft: DraftString): void {
    const valid = draft.lengthPx >= Config.STRING_MIN_LENGTH;
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = valid ? draft.color : 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(draft.p1.x, draft.p1.y);
    ctx.lineTo(draft.p2.x, draft.p2.y);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const pt of [draft.p1, draft.p2]) {
      ctx.fillStyle = valid ? draft.color : '#ffffff';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const midX = (draft.p1.x + draft.p2.x) * 0.5;
    const midY = (draft.p1.y + draft.p2.y) * 0.5 - 18;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(
      valid ? `${draft.noteName} · ${Math.round(draft.freq)} Hz · ${draft.angleDeg}°` : 'Biraz daha ger...',
      midX,
      midY,
    );
    ctx.restore();
  }

  private drawDrumPads(
    ctx: CanvasRenderingContext2D,
    pads: DrumPad[],
    width: number,
    height: number,
  ): void {
    const base = Math.min(width, height);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      const cx = pad.nx * width;
      const cy = pad.ny * height;
      const r = pad.nr * base * (1 + pad.energy * 0.14);

      // Dış hale (vuruş anında parlar)
      if (pad.energy > 0.04) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = pad.energy * 0.34;
        ctx.fillStyle = pad.color;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }

      // Ped gövdesi
      ctx.globalAlpha = 0.12 + pad.energy * 0.28;
      ctx.fillStyle = pad.color;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Keskin kenar halkası
      ctx.globalAlpha = 0.58 + pad.energy * 0.42;
      ctx.strokeStyle = pad.energy > 0.5 ? '#ffffff' : pad.color;
      ctx.lineWidth = 1.8 + pad.energy * 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // İç hedef halkası
      ctx.globalAlpha = 0.28 + pad.energy * 0.35;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      // Etiket
      ctx.globalAlpha = 0.85 + pad.energy * 0.15;
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText(pad.label, cx, cy);
    }

    ctx.restore();
  }

  private drawParticleField(
    ctx: CanvasRenderingContext2D,
    particles: FieldParticle[],
    primary: string,
    secondary: string,
  ): void {
    const colors = [primary, secondary, '#38bdf8', '#f8fafc'];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const spdFactor = Math.min(1, p.speed / 420);
      ctx.strokeStyle = colors[p.hueIdx];
      ctx.globalAlpha = 0.42 + spdFactor * 0.52;
      ctx.lineWidth = p.size * (0.8 + spdFactor * 0.7);
      const tx = p.x - p.vx * 0.032;
      const ty = p.y - p.vy * 0.032;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(p.x + 0.5, p.y + 0.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawRipple(ctx: CanvasRenderingContext2D, ripple: ShockwaveRipple): void {
    const ratio = ripple.life / ripple.maxLife;
    ctx.save();
    ctx.strokeStyle = ripple.color;
    ctx.globalAlpha = ratio * 0.72;
    ctx.lineWidth = 1.5 + ratio * 2;
    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawSpark(ctx: CanvasRenderingContext2D, p: StringParticle): void {
    const ratio = p.life / p.maxLife;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ratio * 0.9;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.4 + ratio * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTrails(ctx: CanvasRenderingContext2D, trails: TrailPoint[]): void {
    if (trails.length < 2) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 1; i < trails.length; i++) {
      const a = trails[i - 1];
      const b = trails[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 150) continue;
      ctx.globalAlpha = b.alpha * 0.6;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.5 + b.alpha * 4.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHandSkeleton(
    ctx: CanvasRenderingContext2D,
    landmarks: NormalizedLandmark[],
    rect: VideoRect,
    accentColor: string,
  ): void {
    const len = Math.min(21, landmarks.length);
    for (let i = 0; i < len; i++) {
      this.ptsX[i] = rect.x + landmarks[i].x * rect.w;
      this.ptsY[i] = rect.y + landmarks[i].y * rect.h;
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    for (let i = 0; i < HAND_CONNECTIONS.length; i++) {
      const [s, e] = HAND_CONNECTIONS[i];
      if (s >= len || e >= len) continue;
      ctx.moveTo(this.ptsX[s], this.ptsY[s]);
      ctx.lineTo(this.ptsX[e], this.ptsY[e]);
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = accentColor;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.82;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    for (let i = 0; i < len; i++) {
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle = isTip ? accentColor : 'rgba(255,255,255,0.82)';
      ctx.beginPath();
      ctx.arc(this.ptsX[i], this.ptsY[i], isTip ? 4.4 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawGestureAffordance(
    ctx: CanvasRenderingContext2D,
    g: HandGestureState,
    rect: VideoRect,
    mode: AppMode,
    brushSize: number,
    eraserRadius: number,
    color: string,
  ): void {
    const ix = rect.x + g.indexPos.x * rect.w;
    const iy = rect.y + g.indexPos.y * rect.h;
    const px = rect.x + g.palmCenter.x * rect.w;
    const py = rect.y + g.palmCenter.y * rect.h;

    ctx.save();

    if (
      g.eraseProgress > 0.08 &&
      g.eraseProgress < 1 &&
      (mode === 'draw' || mode === 'mandala' || mode === 'music')
    ) {
      // Açık avuç silgi onay halkası (kazara silmeyi önler)
      const r = mode === 'music' ? Config.STRING_ERASE_RADIUS : eraserRadius;
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(
        px,
        py,
        r * 0.75,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * g.eraseProgress,
      );
      ctx.stroke();
    } else if (
      g.gesture === 'erase' &&
      (mode === 'draw' || mode === 'mandala' || mode === 'music')
    ) {
      const r = mode === 'music' ? Config.STRING_ERASE_RADIUS : eraserRadius;
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.92)';
      ctx.fillStyle = 'rgba(251, 113, 133, 0.12)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (g.gesture === 'resize' && (mode === 'draw' || mode === 'mandala')) {
      ctx.strokeStyle = color;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ix, iy, Math.max(8, brushSize), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(brushSize)} px`, ix, iy - brushSize - 12);
    } else if (
      g.gesture === 'fist' &&
      (mode === 'draw' || mode === 'mandala') &&
      g.exportProgress > 0.05
    ) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(px, py, 34, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(px, py, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.exportProgress);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PNG', px, py);
    } else if (mode === 'particles' && g.gesture === 'pinch') {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 24, 0, Math.PI * 2);
      ctx.stroke();
    } else if ((g.gesture === 'point' || g.gesture === 'idle') && (mode === 'music' || mode === 'rhythm')) {
      ctx.strokeStyle = color;
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ix, iy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ix, iy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}
