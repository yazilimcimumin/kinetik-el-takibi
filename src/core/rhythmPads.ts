/** Ritim Modu — Uzamsal Hava Davulu ve Perküsyon Pedleri */
import { Config } from '../config';
import type { SynthEngine } from '../audio/synthEngine';
import type { DrumPad, ShockwaveRipple } from '../types';

export type DrumLayoutId = 'classic' | 'pro';

export class RhythmPads {
  private pads: DrumPad[] = [];
  private ripples: ShockwaveRipple[] = [];
  private lastHitLabel: string | null = null;
  private pulseIntensity = 0;

  constructor() {
    this.setLayout('classic');
  }

  setLayout(layout: DrumLayoutId): void {
    if (layout === 'classic') {
      this.pads = [
        { id: 'kick', kind: 'kick', label: 'KICK', color: '#f5b942', nx: 0.25, ny: 0.62, nr: 0.115, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'sub', kind: 'sub', label: 'SUB', color: '#fb7185', nx: 0.75, ny: 0.62, nr: 0.115, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'snare', kind: 'snare', label: 'SNARE', color: '#38bdf8', nx: 0.34, ny: 0.34, nr: 0.098, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'clap', kind: 'clap', label: 'CLAP', color: '#a78bfa', nx: 0.66, ny: 0.34, nr: 0.098, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'hat', kind: 'hat', label: 'HAT', color: '#34d399', nx: 0.16, ny: 0.36, nr: 0.082, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'bell', kind: 'bell', label: 'BELL', color: '#facc15', nx: 0.84, ny: 0.36, nr: 0.082, energy: 0, lastHitMs: 0, activeHands: new Set() },
      ];
    } else {
      this.pads = [
        { id: 'hat', kind: 'hat', label: 'HAT', color: '#34d399', nx: 0.14, ny: 0.28, nr: 0.075, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'snare', kind: 'snare', label: 'SNARE', color: '#38bdf8', nx: 0.32, ny: 0.28, nr: 0.082, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'clap', kind: 'clap', label: 'CLAP', color: '#a78bfa', nx: 0.68, ny: 0.28, nr: 0.082, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'bell', kind: 'bell', label: 'BELL', color: '#facc15', nx: 0.86, ny: 0.28, nr: 0.075, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'tomLow', kind: 'tomLow', label: 'TOM L', color: '#fb923c', nx: 0.2, ny: 0.56, nr: 0.088, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'kick', kind: 'kick', label: 'KICK', color: '#f5b942', nx: 0.4, ny: 0.62, nr: 0.102, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'sub', kind: 'sub', label: 'SUB', color: '#fb7185', nx: 0.6, ny: 0.62, nr: 0.102, energy: 0, lastHitMs: 0, activeHands: new Set() },
        { id: 'tomHigh', kind: 'tomHigh', label: 'TOM H', color: '#22d3ee', nx: 0.8, ny: 0.56, nr: 0.088, energy: 0, lastHitMs: 0, activeHands: new Set() },
      ];
    }
  }

  getPads(): DrumPad[] {
    return this.pads;
  }

  getRipples(): ShockwaveRipple[] {
    return this.ripples;
  }

  getLastHitLabel(): string | null {
    return this.lastHitLabel;
  }

  getPulseIntensity(): number {
    return this.pulseIntensity;
  }

  /** Parmak veya imleç ped içine girdiğinde hız duyarlı vuruş tetikle */
  checkHit(
    handId: number,
    px: number,
    py: number,
    speedPxPerSec: number,
    width: number,
    height: number,
    synth: SynthEngine,
    nowMs: number,
  ): void {
    const base = Math.min(width, height);

    for (const pad of this.pads) {
      const cx = pad.nx * width;
      const cy = pad.ny * height;
      const r = pad.nr * base;
      const inside = Math.hypot(px - cx, py - cy) <= r;

      if (inside && !pad.activeHands.has(handId)) {
        if (nowMs - pad.lastHitMs >= Config.DRUM_HIT_COOLDOWN_MS) {
          pad.lastHitMs = nowMs;
          const velocity = Math.min(1, Math.max(0.32, speedPxPerSec / 1150));
          pad.energy = Math.min(1, 0.72 + velocity * 0.28);
          this.lastHitLabel = pad.label;
          if (pad.kind === 'kick' || pad.kind === 'sub') {
            this.pulseIntensity = Math.min(1, 0.55 + velocity * 0.45);
          }

          synth.playDrum(pad.kind, velocity, pad.nx);
          this.ripples.push({
            x: cx,
            y: cy,
            radius: r * 0.85,
            maxRadius: r * (1.7 + velocity * 0.75),
            life: 0.42,
            maxLife: 0.42,
            color: pad.color,
          });
        }
        pad.activeHands.add(handId);
      } else if (!inside && pad.activeHands.has(handId)) {
        pad.activeHands.delete(handId);
      }
    }
  }

  releaseHand(handId: number): void {
    for (const pad of this.pads) {
      pad.activeHands.delete(handId);
    }
  }

  clearRipples(): void {
    this.ripples = [];
    this.lastHitLabel = null;
  }

  update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    const decay = Math.exp(-6.2 * dt);

    for (const pad of this.pads) {
      if (pad.energy > 0.01) {
        pad.energy *= decay;
      } else {
        pad.energy = 0;
      }
    }

    this.pulseIntensity *= Math.exp(-5.4 * dt);
    if (this.pulseIntensity < 0.01) this.pulseIntensity = 0;

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.ripples.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      r.radius = r.maxRadius * (0.45 + 0.55 * eased);
    }
  }
}
