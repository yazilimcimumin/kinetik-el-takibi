/** Uzamsal Harmonik Tel Enstrümanı — Fizik, Etkileşim ve Parçacık Motoru */
import { Config } from '../config';
import type { SynthEngine } from '../audio/synthEngine';
import type {
  HarmonicString,
  Point2D,
  ShockwaveRipple,
  StringParticle,
  StringPresetId,
} from '../types';

export interface DraftString {
  handId: number;
  p1: Point2D;
  p2: Point2D;
  noteName: string;
  freq: number;
  color: string;
  angleDeg: number;
  lengthPx: number;
}

interface ActiveManipulation {
  mode: 'create' | 'resize' | 'move';
  stringId?: string;
  handle?: 'p1' | 'p2';
  p1: Point2D;
  p2: Point2D;
  grabOffset?: Point2D;
  origP1?: Point2D;
  origP2?: Point2D;
  lastMidi?: number;
  draft?: DraftString;
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function distToSegment(p: Point2D, a: Point2D, b: Point2D): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq));
  return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
}

function segmentIntersection(
  a: Point2D,
  b: Point2D,
  c: Point2D,
  d: Point2D,
): { point: Point2D; tOnCD: number } | null {
  const rX = b.x - a.x;
  const rY = b.y - a.y;
  const sX = d.x - c.x;
  const sY = d.y - c.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-6) return null;

  const qpx = c.x - a.x;
  const qpy = c.y - a.y;
  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;

  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return {
      point: { x: a.x + t * rX, y: a.y + t * rY },
      tOnCD: u,
    };
  }
  return null;
}

export class StringInstrument {
  private strings: HarmonicString[] = [];
  private particles: StringParticle[] = [];
  private ripples: ShockwaveRipple[] = [];
  private readonly manipulations = new Map<number, ActiveManipulation>();
  private nextId = 1;
  private lastNote: string | null = null;

  getStrings(): HarmonicString[] {
    return this.strings;
  }

  getParticles(): StringParticle[] {
    return this.particles;
  }

  getRipples(): ShockwaveRipple[] {
    return this.ripples;
  }

  getLastNote(): string | null {
    return this.lastNote;
  }

  getDraftStrings(): DraftString[] {
    const drafts: DraftString[] = [];
    for (const manip of this.manipulations.values()) {
      if (manip.mode === 'create' && manip.draft) {
        drafts.push(manip.draft);
      }
    }
    return drafts;
  }

  clearAll(): void {
    this.strings = [];
    this.manipulations.clear();
    this.lastNote = null;
  }

  /** Mevcut tüm telleri yeni gam ve boyuta göre yeniden akort et */
  reQuantizeAll(synth: SynthEngine, width: number, height: number): void {
    const refMax = Math.hypot(width, height) * 0.62;
    for (const s of this.strings) {
      const pitch = synth.quantizeLengthToPitch(dist(s.p1, s.p2), refMax);
      s.freq = pitch.freq;
      s.midi = pitch.midi;
      s.noteName = pitch.noteName;
      s.color = pitch.color;
      s.visualFreq = 22 + (pitch.midi - 44) * 0.9;
    }
  }

  /** Ekran boyutu değiştiğinde telleri orantılı ölçekle */
  scaleStrings(oldW: number, oldH: number, newW: number, newH: number): void {
    if (oldW <= 0 || oldH <= 0 || (oldW === newW && oldH === newH)) return;
    const sx = newW / oldW;
    const sy = newH / oldH;
    for (const s of this.strings) {
      s.p1 = { x: s.p1.x * sx, y: s.p1.y * sy };
      s.p2 = { x: s.p2.x * sx, y: s.p2.y * sy };
    }
  }

  /** Hazır estetik tel dizilimleri yükle */
  loadPreset(
    preset: StringPresetId,
    synth: SynthEngine,
    width: number,
    height: number,
  ): void {
    this.strings = [];
    this.manipulations.clear();
    const refMax = Math.hypot(width, height) * 0.62;

    const addStr = (p1: Point2D, p2: Point2D) => {
      const pitch = synth.quantizeLengthToPitch(dist(p1, p2), refMax);
      this.strings.push({
        id: `str-${this.nextId++}`,
        p1,
        p2,
        freq: pitch.freq,
        midi: pitch.midi,
        noteName: pitch.noteName,
        color: pitch.color,
        amplitude: 0,
        phase: Math.random() * Math.PI * 2,
        visualFreq: 22 + (pitch.midi - 44) * 0.9,
        pluckRatio: 0.5,
        energy: 0.15,
        lastPluckMs: 0,
      });
    };

    if (preset === 'harp') {
      const count = 7;
      const leftX = width * 0.22;
      const rightX = width * 0.78;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const x = leftX + (rightX - leftX) * t;
        const bottomY = height * 0.78;
        const topY = height * (0.2 + t * 0.36);
        addStr({ x, y: bottomY }, { x: x + width * 0.04, y: topY });
      }
    } else if (preset === 'fan') {
      const count = 7;
      const anchorX = width * 0.5;
      const anchorY = height * 0.84;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const angle = -Math.PI * 0.82 + t * Math.PI * 0.64;
        const len = height * (0.64 - Math.abs(t - 0.5) * 0.36);
        const endX = anchorX + Math.cos(angle) * len;
        const endY = anchorY + Math.sin(angle) * len;
        addStr(
          { x: anchorX + Math.cos(angle) * 48, y: anchorY + Math.sin(angle) * 48 },
          { x: endX, y: endY },
        );
      }
    } else {
      // Paralel yükselen merdiven dizilimi
      const count = 8;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const y = height * (0.76 - t * 0.54);
        const span = width * (0.62 - t * 0.38);
        const cx = width * 0.5;
        addStr({ x: cx - span * 0.5, y }, { x: cx + span * 0.5, y });
      }
    }
  }

  /** Pinch başlangıcı: var olan teli tut/boyutlandır/döndür veya yeni tel ger */
  startPinch(
    handId: number,
    point: Point2D,
    width: number,
    height: number,
    synth: SynthEngine,
  ): void {
    void synth.ensureUnlocked();
    const refMax = Math.hypot(width, height) * 0.62;

    // 1. Önce uç nokta tutamaçlarını kontrol et (boyut + yön ayarı)
    for (let i = this.strings.length - 1; i >= 0; i--) {
      const s = this.strings[i];
      if (dist(point, s.p1) <= Config.STRING_HANDLE_HIT_RADIUS) {
        s.isSelected = true;
        this.manipulations.set(handId, {
          mode: 'resize',
          stringId: s.id,
          handle: 'p1',
          p1: { ...s.p1 },
          p2: { ...s.p2 },
          lastMidi: s.midi,
        });
        return;
      }
      if (dist(point, s.p2) <= Config.STRING_HANDLE_HIT_RADIUS) {
        s.isSelected = true;
        this.manipulations.set(handId, {
          mode: 'resize',
          stringId: s.id,
          handle: 'p2',
          p1: { ...s.p1 },
          p2: { ...s.p2 },
          lastMidi: s.midi,
        });
        return;
      }
    }

    // 2. Gövdeden tutarak taşıma
    for (let i = this.strings.length - 1; i >= 0; i--) {
      const s = this.strings[i];
      if (distToSegment(point, s.p1, s.p2) <= 20) {
        s.isSelected = true;
        this.manipulations.set(handId, {
          mode: 'move',
          stringId: s.id,
          p1: { ...s.p1 },
          p2: { ...s.p2 },
          grabOffset: { ...point },
          origP1: { ...s.p1 },
          origP2: { ...s.p2 },
          lastMidi: s.midi,
        });
        return;
      }
    }

    // 3. Boş alanda yeni nota teli oluştur
    const pitch = synth.quantizeLengthToPitch(Config.STRING_MIN_LENGTH, refMax);
    this.manipulations.set(handId, {
      mode: 'create',
      p1: { ...point },
      p2: { ...point },
      lastMidi: pitch.midi,
      draft: {
        handId,
        p1: { ...point },
        p2: { ...point },
        noteName: pitch.noteName,
        freq: pitch.freq,
        color: pitch.color,
        angleDeg: 0,
        lengthPx: 0,
      },
    });
  }

  /** Pinch hareketi: canlı uzunluk, açı ve akort güncelleme */
  updatePinch(
    handId: number,
    point: Point2D,
    width: number,
    height: number,
    synth: SynthEngine,
  ): void {
    const manip = this.manipulations.get(handId);
    if (!manip) return;
    const refMax = Math.hypot(width, height) * 0.62;

    if (manip.mode === 'create') {
      manip.p2 = { ...point };
      const lengthPx = dist(manip.p1, manip.p2);
      const pitch = synth.quantizeLengthToPitch(lengthPx, refMax);
      const angleDeg = Math.round(
        (Math.atan2(manip.p2.y - manip.p1.y, manip.p2.x - manip.p1.x) * 180) /
          Math.PI,
      );

      manip.draft = {
        handId,
        p1: manip.p1,
        p2: manip.p2,
        noteName: pitch.noteName,
        freq: pitch.freq,
        color: pitch.color,
        angleDeg,
        lengthPx: Math.round(lengthPx),
      };

      if (lengthPx >= Config.STRING_MIN_LENGTH && pitch.midi !== manip.lastMidi) {
        manip.lastMidi = pitch.midi;
        synth.playTuneTick(pitch.freq, (manip.p1.x + manip.p2.x) * 0.5 / width);
      }
    } else if (manip.mode === 'resize' && manip.stringId && manip.handle) {
      const target = this.strings.find((s) => s.id === manip.stringId);
      if (!target) return;

      const nextP1 = manip.handle === 'p1' ? { ...point } : target.p1;
      const nextP2 = manip.handle === 'p2' ? { ...point } : target.p2;
      const lengthPx = dist(nextP1, nextP2);

      if (lengthPx >= Config.STRING_MIN_LENGTH * 0.7) {
        if (manip.handle === 'p1') target.p1 = { ...point };
        else target.p2 = { ...point };

        const pitch = synth.quantizeLengthToPitch(lengthPx, refMax);
        target.freq = pitch.freq;
        target.midi = pitch.midi;
        target.noteName = pitch.noteName;
        target.color = pitch.color;
        target.visualFreq = 22 + (pitch.midi - 44) * 0.9;
        target.energy = 0.4;

        if (pitch.midi !== manip.lastMidi) {
          manip.lastMidi = pitch.midi;
          synth.playTuneTick(
            pitch.freq,
            (target.p1.x + target.p2.x) * 0.5 / width,
          );
        }
      }
    } else if (
      manip.mode === 'move' &&
      manip.stringId &&
      manip.grabOffset &&
      manip.origP1 &&
      manip.origP2
    ) {
      const target = this.strings.find((s) => s.id === manip.stringId);
      if (!target) return;
      const dx = point.x - manip.grabOffset.x;
      const dy = point.y - manip.grabOffset.y;
      target.p1 = { x: manip.origP1.x + dx, y: manip.origP1.y + dy };
      target.p2 = { x: manip.origP2.x + dx, y: manip.origP2.y + dy };
      target.energy = 0.3;
    }
  }

  /** Pinch bırakıldığında teli sabitle ve yumuşak harmonik sesle onayla */
  endPinch(
    handId: number,
    width: number,
    height: number,
    synth: SynthEngine,
  ): void {
    const manip = this.manipulations.get(handId);
    if (!manip) return;

    if (manip.mode === 'create') {
      const lengthPx = dist(manip.p1, manip.p2);
      if (lengthPx >= Config.STRING_MIN_LENGTH) {
        if (this.strings.length >= Config.MAX_STRINGS) {
          this.strings.shift();
        }
        const refMax = Math.hypot(width, height) * 0.62;
        const pitch = synth.quantizeLengthToPitch(lengthPx, refMax);
        const created: HarmonicString = {
          id: `str-${this.nextId++}`,
          p1: { ...manip.p1 },
          p2: { ...manip.p2 },
          freq: pitch.freq,
          midi: pitch.midi,
          noteName: pitch.noteName,
          color: pitch.color,
          amplitude: 16,
          phase: 0,
          visualFreq: 22 + (pitch.midi - 44) * 0.9,
          pluckRatio: 0.5,
          energy: 0.75,
          lastPluckMs: performance.now(),
        };
        this.strings.push(created);
        this.lastNote = pitch.noteName;
        const midX = (created.p1.x + created.p2.x) * 0.5;
        const midY = (created.p1.y + created.p2.y) * 0.5;
        synth.playPluck(pitch.freq, 0.5, midX / width);
        this.spawnBurst(midX, midY, created.p1, created.p2, pitch.color, 0.45);
      }
    } else if (manip.stringId) {
      const target = this.strings.find((s) => s.id === manip.stringId);
      if (target) {
        target.isSelected = false;
      }
    }

    this.manipulations.delete(handId);
  }

  isManipulating(handId: number): boolean {
    return this.manipulations.has(handId);
  }

  /** Tek parmak / imleç hareketiyle telleri hız duyarlı çal */
  checkPluck(
    prevPt: Point2D,
    currPt: Point2D,
    speedPxPerSec: number,
    width: number,
    synth: SynthEngine,
    nowMs: number,
  ): void {
    const moveDist = dist(prevPt, currPt);
    if (moveDist < 1.5) return;

    for (const s of this.strings) {
      if (s.isSelected) continue;
      if (nowMs - s.lastPluckMs < Config.STRING_PLUCK_COOLDOWN_MS) continue;

      const hit = segmentIntersection(prevPt, currPt, s.p1, s.p2);
      if (!hit) continue;

      // Hızı normalize et: yavaş dokunuş ~0.18, hızlı vuruş ~1.0
      const velocity = Math.min(1, Math.max(0.18, speedPxPerSec / 1450));
      s.lastPluckMs = nowMs;
      s.amplitude = Math.min(48, 10 + velocity * 34);
      s.energy = Math.min(1, 0.55 + velocity * 0.45);
      s.phase = 0;
      s.pluckRatio = Math.min(0.88, Math.max(0.12, hit.tOnCD));
      this.lastNote = s.noteName;

      synth.playPluck(s.freq, velocity, hit.point.x / width);
      this.spawnBurst(hit.point.x, hit.point.y, s.p1, s.p2, s.color, velocity);
    }
  }

  /** Açık avuç silgisiyle teli çözerek sil */
  eraseAt(point: Point2D, radius: number = Config.STRING_ERASE_RADIUS): boolean {
    let removed = false;
    this.strings = this.strings.filter((s) => {
      if (distToSegment(point, s.p1, s.p2) <= radius) {
        const midX = (s.p1.x + s.p2.x) * 0.5;
        const midY = (s.p1.y + s.p2.y) * 0.5;
        this.spawnBurst(midX, midY, s.p1, s.p2, s.color, 0.6);
        removed = true;
        return false;
      }
      return true;
    });
    return removed;
  }

  private spawnBurst(
    x: number,
    y: number,
    p1: Point2D,
    p2: Point2D,
    color: string,
    velocity: number,
  ): void {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    // Tele dik normal vektör
    const nx = -dy / len;
    const ny = dx / len;

    this.ripples.push({
      x,
      y,
      radius: 6,
      maxRadius: 34 + velocity * 72,
      life: 0.48 + velocity * 0.25,
      maxLife: 0.48 + velocity * 0.25,
      color,
    });

    const count = Math.round(7 + velocity * 14);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const spread = (Math.random() - 0.5) * 1.4;
      const speed = (65 + Math.random() * 210) * (0.45 + velocity * 0.9);
      const vx = (nx * side + (dx / len) * spread) * speed;
      const vy = (ny * side + (dy / len) * spread) * speed;
      const life = 0.35 + Math.random() * 0.45;
      this.particles.push({
        x,
        y,
        vx,
        vy,
        life,
        maxLife: life,
        size: 1.8 + Math.random() * (2.5 + velocity * 2.2),
        color,
      });
    }
  }

  /** Animasyon ve fizik güncellemesi */
  update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));

    for (const s of this.strings) {
      if (s.amplitude > 0.08) {
        s.phase += dt * s.visualFreq;
        s.amplitude *= Math.exp(-3.1 * dt);
      } else {
        s.amplitude = 0;
      }
      if (s.energy > 0.14) {
        s.energy = Math.max(0.14, s.energy - dt * 1.4);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.22, dt);
      p.vy *= Math.pow(0.22, dt);
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.ripples.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      r.radius = 6 + (r.maxRadius - 6) * eased;
    }
  }
}
