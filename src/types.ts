export type AppMode = 'draw' | 'mandala' | 'music' | 'rhythm' | 'particles';

export type GestureType = 'idle' | 'pinch' | 'point' | 'erase' | 'resize' | 'fist';

export type ScaleId = 'pentatonic' | 'hijaz' | 'minor' | 'dorian' | 'major';

export type InstrumentId = 'harp' | 'analog' | 'glass' | 'bass';

export type StringPresetId = 'harp' | 'fan' | 'ladder';

export type PerformanceProfile = 'turbo' | 'balanced' | 'detail';

export type DrumKind =
  | 'kick'
  | 'snare'
  | 'hat'
  | 'clap'
  | 'tomLow'
  | 'tomHigh'
  | 'bell'
  | 'sub';

export type ParticleBehavior = 'vortex' | 'galaxy' | 'fluid';

export type InputSource = 'camera' | 'pointer';

export type CameraStatus = 'loading' | 'running' | 'pointer' | 'stopped' | 'error';

export type BackdropMode = 'camera' | 'dim' | 'void';

export interface Point2D {
  x: number;
  y: number;
}

export interface VideoRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HandGestureState {
  handId: number;
  gesture: GestureType;
  /** Filtered index fingertip (normalized 0..1 within video frame, mirrored) */
  indexPos: Point2D;
  /** Index velocity (normalized units / sec) */
  indexVel: Point2D;
  /** Thumb tip (normalized 0..1 within video frame, mirrored) */
  thumbPos: Point2D;
  /** Midpoint between thumb & index (normalized 0..1 within video frame, mirrored) */
  pinchCenter: Point2D;
  /** Palm center (normalized 0..1 within video frame, mirrored) */
  palmCenter: Point2D;
  /** Normalized depth (indexTip.z) */
  depth: number;
  /** Scale-invariant pinch ratio (distance / palmScale) */
  pinchDistance: number;
  /** Scale-invariant spread ratio between index & middle tips */
  spreadDistance: number;
  /** Progress of open-palm erase confirmation (0..1) */
  eraseProgress: number;
  /** Progress of fist hold export (0..1) */
  exportProgress: number;
  /** True right on the frame fist hold completes */
  exportTriggered: boolean;
}

export interface HarmonicString {
  id: string;
  p1: Point2D;
  p2: Point2D;
  freq: number;
  midi: number;
  noteName: string;
  color: string;
  amplitude: number;
  phase: number;
  visualFreq: number;
  pluckRatio: number;
  energy: number;
  lastPluckMs: number;
  isSelected?: boolean;
}

export interface DrumPad {
  id: string;
  kind: DrumKind;
  label: string;
  color: string;
  /** Normalized coordinates (0..1) */
  nx: number;
  ny: number;
  /** Normalized radius relative to min(w, h) */
  nr: number;
  energy: number;
  lastHitMs: number;
  activeHands: Set<number>;
}

export interface FieldParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  hueIdx: number;
  speed: number;
}

export interface StringParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface ShockwaveRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
  color: string;
}

export interface TelemetrySnapshot {
  fps: number;
  latencyMs: number;
  handsDetected: number;
  activeGesture: GestureType;
  stringCount: number;
  lastNote: string | null;
}

export interface PalettePreset {
  id: string;
  label: string;
  primary: string;
  secondary: string;
}

export interface BetaFlags {
  chordEngine: boolean;
  dualHandMod: boolean;
  looper: boolean;
  webMidi: boolean;
  videoRecorder: boolean;
}

