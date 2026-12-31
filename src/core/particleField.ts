/** Parçacık Girdabı / Yerçekimi Alanı Motoru (GPU-dostu hızlı döngü) */
import type { FieldParticle, ParticleBehavior } from '../types';

export interface FieldAttractor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  strength: number; // + çekim/girdap, - itme/süpernova
  isSingularity: boolean;
}

export class ParticleField {
  private particles: FieldParticle[] = [];
  private behavior: ParticleBehavior = 'vortex';
  private width = 1280;
  private height = 720;

  constructor(count: number, width: number, height: number) {
    this.init(count, width, height);
  }

  init(count: number, width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.particles = new Array(count);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * Math.min(width, height) * 0.42;
      this.particles[i] = {
        x: width * 0.5 + Math.cos(angle) * radius,
        y: height * 0.5 + Math.sin(angle) * radius,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40,
        size: 1.4 + Math.random() * 2.4,
        hueIdx: i % 4,
        speed: 0,
      };
    }
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    const sx = width / Math.max(1, this.width);
    const sy = height / Math.max(1, this.height);
    this.width = width;
    this.height = height;
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].x *= sx;
      this.particles[i].y *= sy;
    }
  }

  setBehavior(behavior: ParticleBehavior): void {
    this.behavior = behavior;
  }

  getBehavior(): ParticleBehavior {
    return this.behavior;
  }

  getParticles(): FieldParticle[] {
    return this.particles;
  }

  burstSupernova(x: number, y: number, power = 620): void {
    const arr = this.particles;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy) + 12;
      if (d < 520) {
        const force = (1 - d / 520) * power;
        p.vx += (dx / d) * force;
        p.vy += (dy / d) * force;
      }
    }
  }

  update(dtSec: number, attractors: FieldAttractor[], timeSec: number): void {
    const dt = Math.min(0.04, Math.max(0.002, dtSec));
    const arr = this.particles;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const behavior = this.behavior;
    const drag = Math.pow(behavior === 'fluid' ? 0.34 : 0.45, dt);

    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      let ax = 0;
      let ay = 0;

      // Doğal ortam akışı (el yokken de canlı görünsün)
      if (behavior === 'galaxy') {
        const dx = cx - p.x;
        const dy = cy - p.y;
        const d = Math.hypot(dx, dy) + 40;
        const pull = 125;
        ax += (dx / d) * pull - (dy / d) * 95;
        ay += (dy / d) * pull + (dx / d) * 95;
      } else if (behavior === 'fluid') {
        const flowAngle =
          Math.sin(p.x * 0.0042 + timeSec * 0.8) +
          Math.cos(p.y * 0.0042 - timeSec * 0.65);
        ax += Math.cos(flowAngle) * 140;
        ay += Math.sin(flowAngle) * 140;
      } else {
        // Hafif merkez çekimi
        const dx = cx - p.x;
        const dy = cy - p.y;
        ax += dx * 0.14;
        ay += dy * 0.14;
      }

      // El çekim / girdap / patlama kuvvetleri
      for (let j = 0; j < attractors.length; j++) {
        const att = attractors[j];
        const dx = att.x - p.x;
        const dy = att.y - p.y;
        const distSq = dx * dx + dy * dy + 900;
        const d = Math.sqrt(distSq);

        if (att.isSingularity) {
          // Pinch -> kara delik girdap halkası
          const pull = (460000 / distSq) * att.strength;
          const swirl = (310000 / distSq) * att.strength;
          ax += (dx / d) * pull - (dy / d) * swirl;
          ay += (dy / d) * pull + (dx / d) * swirl;
        } else {
          const pull = (280000 / distSq) * att.strength;
          const swirl = (behavior === 'vortex' ? 190000 : 80000) / distSq;
          ax += (dx / d) * pull - (dy / d) * swirl;
          ay += (dy / d) * pull + (dx / d) * swirl;
          // Hızlı el savurmasının rüzgar etkisi
          if (d < 160) {
            const wake = (1 - d / 160) * 1.1;
            ax += att.vx * wake;
            ay += att.vy * wake;
          }
        }
      }

      p.vx = (p.vx + ax * dt) * drag;
      p.vy = (p.vy + ay * dt) * drag;

      // Maksimum hız sınırı
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 920) {
        const s = 920 / spd;
        p.vx *= s;
        p.vy *= s;
        p.speed = 920;
      } else {
        p.speed = spd;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Ekran dışına çıkan parçacıkları yumuşakça sar (torus wrap)
      if (p.x < -12) p.x = w + 12;
      else if (p.x > w + 12) p.x = -12;
      if (p.y < -12) p.y = h + 12;
      else if (p.y > h + 12) p.y = -12;
    }
  }
}
