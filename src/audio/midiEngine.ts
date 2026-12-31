/** Gerçek Tarayıcı Web MIDI Çıkış Motoru (Ableton / FL Studio / Logic / Hardware Synth) */
import type { DrumKind } from '../types';

const DRUM_MIDI_MAP: Record<DrumKind, number> = {
  kick: 36,
  sub: 35,
  snare: 38,
  clap: 39,
  hat: 42,
  tomLow: 45,
  tomHigh: 50,
  bell: 56,
};

export interface MidiPortInfo {
  id: string;
  name: string;
}

export class MidiEngine {
  private access: MIDIAccess | null = null;
  private selectedOutputId: string | null = null;
  private lastCcMs = 0;

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
  }

  async connect(): Promise<{ ok: boolean; ports: MidiPortInfo[]; error?: string }> {
    if (!this.isSupported()) {
      return {
        ok: false,
        ports: [],
        error: 'Bu tarayıcı Web MIDI desteklemiyor (Chrome / Edge önerilir).',
      };
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      const ports = this.getOutputs();
      if (ports.length > 0 && !this.selectedOutputId) {
        this.selectedOutputId = ports[0].id;
      }
      return { ok: true, ports };
    } catch {
      return {
        ok: false,
        ports: [],
        error: 'MIDI erişim izni reddedildi.',
      };
    }
  }

  getOutputs(): MidiPortInfo[] {
    if (!this.access) return [];
    const list: MidiPortInfo[] = [];
    this.access.outputs.forEach((output) => {
      list.push({
        id: output.id,
        name: output.name || output.manufacturer || 'MIDI Çıkışı',
      });
    });
    return list;
  }

  selectOutput(id: string): void {
    this.selectedOutputId = id;
  }

  private getSelectedOutput(): MIDIOutput | null {
    if (!this.access) return null;
    if (this.selectedOutputId) {
      const found = this.access.outputs.get(this.selectedOutputId);
      if (found) return found;
    }
    const iter = this.access.outputs.values().next();
    return iter.done ? null : iter.value;
  }

  /** Kanal 1 üzerinden melodik MIDI notası gönder (Note On + otomatik Note Off) */
  sendNote(midi: number, velocity: number, durationMs = 480): void {
    const out = this.getSelectedOutput();
    if (!out) return;
    const note = Math.max(0, Math.min(127, Math.round(midi)));
    const vel = Math.max(12, Math.min(127, Math.round(velocity * 127)));
    try {
      out.send([0x90, note, vel]);
      out.send([0x80, note, 0], performance.now() + durationMs);
    } catch {
      // Port bağlantısı koparsa sessizce geç
    }
  }

  /** Kanal 10 (GM Drum) üzerinden davul MIDI notası gönder */
  sendDrum(kind: DrumKind, velocity: number): void {
    const out = this.getSelectedOutput();
    if (!out) return;
    const note = DRUM_MIDI_MAP[kind];
    const vel = Math.max(20, Math.min(127, Math.round(velocity * 127)));
    try {
      out.send([0x99, note, vel]);
      out.send([0x89, note, 0], performance.now() + 140);
    } catch {
      // Port bağlantısı koparsa sessizce geç
    }
  }

  /** İkinci el hareketiyle canlı MIDI CC74 (Filter Cutoff) gönder */
  sendFilterCC(normalized01: number): void {
    const now = performance.now();
    if (now - this.lastCcMs < 35) return;
    this.lastCcMs = now;
    const out = this.getSelectedOutput();
    if (!out) return;
    const val = Math.max(0, Math.min(127, Math.round(normalized01 * 127)));
    try {
      out.send([0xb0, 74, val]);
    } catch {
      // Port bağlantısı koparsa sessizce geç
    }
  }

  disconnect(): void {
    this.access = null;
    this.selectedOutputId = null;
  }
}
