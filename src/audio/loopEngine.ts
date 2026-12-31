/** Gerçek Zamanlı Performans Looper Motoru (Overdub destekli) */
import type { DrumKind } from '../types';

export interface LoopEvent {
  timeMs: number;
  type: 'note' | 'drum';
  freq?: number;
  midi?: number;
  kind?: DrumKind;
  velocity: number;
  panX: number;
}

export class LoopEngine {
  private events: LoopEvent[] = [];
  private readonly durationMs: number;
  private isRecording = false;
  private isPlaying = false;
  private startMs = 0;
  private lastHeadMs = 0;

  constructor(durationMs = 6000) {
    this.durationMs = durationMs;
  }

  getDurationMs(): number {
    return this.durationMs;
  }

  getEventCount(): number {
    return this.events.length;
  }

  getState(): { isRecording: boolean; isPlaying: boolean; eventCount: number } {
    return {
      isRecording: this.isRecording,
      isPlaying: this.isPlaying,
      eventCount: this.events.length,
    };
  }

  toggleRecord(nowMs: number): void {
    if (!this.isPlaying) {
      this.startMs = nowMs;
      this.lastHeadMs = 0;
      this.isPlaying = true;
      this.isRecording = true;
      return;
    }
    this.isRecording = !this.isRecording;
  }

  togglePlay(nowMs: number): void {
    if (this.isPlaying) {
      this.isPlaying = false;
      this.isRecording = false;
    } else {
      this.startMs = nowMs;
      this.lastHeadMs = 0;
      this.isPlaying = true;
    }
  }

  clear(): void {
    this.events = [];
    this.isRecording = false;
    this.isPlaying = false;
    this.lastHeadMs = 0;
  }

  recordNote(
    freq: number,
    midi: number,
    velocity: number,
    panX: number,
    nowMs: number,
  ): void {
    if (!this.isRecording || !this.isPlaying) return;
    const t = ((nowMs - this.startMs) % this.durationMs + this.durationMs) % this.durationMs;
    this.events.push({ timeMs: t, type: 'note', freq, midi, velocity, panX });
  }

  recordDrum(
    kind: DrumKind,
    velocity: number,
    panX: number,
    nowMs: number,
  ): void {
    if (!this.isRecording || !this.isPlaying) return;
    const t = ((nowMs - this.startMs) % this.durationMs + this.durationMs) % this.durationMs;
    this.events.push({ timeMs: t, type: 'drum', kind, velocity, panX });
  }

  /** Bu karede çalınması gereken döngü olaylarını döndür ve oynatma imlecini (0..1) güncelle */
  tick(
    nowMs: number,
    onEvent: (ev: LoopEvent) => void,
  ): number {
    if (!this.isPlaying) return 0;

    const headMs =
      ((nowMs - this.startMs) % this.durationMs + this.durationMs) % this.durationMs;
    const prevMs = this.lastHeadMs;
    this.lastHeadMs = headMs;

    if (this.events.length > 0) {
      const wrapped = headMs < prevMs;
      for (let i = 0; i < this.events.length; i++) {
        const ev = this.events[i];
        const hit = wrapped
          ? ev.timeMs >= prevMs || ev.timeMs < headMs
          : ev.timeMs >= prevMs && ev.timeMs < headMs;
        if (hit) {
          onEvent(ev);
        }
      }
    }

    return headMs / this.durationMs;
  }
}
