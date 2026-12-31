import type {
  InstrumentId,
  PalettePreset,
  ParticleBehavior,
  PerformanceProfile,
  ScaleId,
  StringPresetId,
} from './types';

/** Sistem ve Enstrüman Konfigürasyonu */
export const Config = {
  // Kamera (yüksek doğruluk ve hız için doğal 16:9 profil)
  CAMERA_WIDTH: 1280,
  CAMERA_HEIGHT: 720,
  CAMERA_FPS: 60,

  // MediaPipe Hand Landmarker (yanlış pozitifleri azaltan yüksek güven eşikleri)
  MEDIAPIPE_WASM_URL:
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm',
  MODEL_URL:
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  MAX_HANDS: 2,
  MIN_HAND_DETECTION_CONFIDENCE: 0.72,
  MIN_HAND_PRESENCE_CONFIDENCE: 0.7,
  MIN_TRACKING_CONFIDENCE: 0.68,

  // Varsayılan çizim değerleri
  CANVAS_BG: '#06070a',
  DRAW_COLOR: '#f5b942',
  DRAW_COLOR_SECONDARY: '#8b7cf6',
  LINE_THICKNESS_MIN: 2,
  LINE_THICKNESS_MAX: 38,
  DEFAULT_BRUSH_SIZE: 10,
  DEFAULT_ERASER_RADIUS: 42,

  // Skeleton görselleştirme
  SKELETON_COLOR: 'rgba(245, 215, 160, 0.88)',
  SKELETON_GLOW: 'rgba(245, 185, 66, 0.45)',
  SKELETON_THICKNESS: 2,
  SKELETON_CIRCLE_RADIUS: 3.5,

  // El boyutuna bağımsız (scale-invariant) jest eşikleri
  PINCH_RATIO_ENTER: 0.34,
  PINCH_RATIO_EXIT: 0.44,
  ERASE_HOLD_MS: 220, // Kazara silmeyi önlemek için açık avuç doğrulama süresi
  FIST_HOLD_MS: 120,
  FIST_EXPORT_HOLD_MS: 1150,

  // Müzik telleri
  STRING_MIN_LENGTH: 80,
  STRING_HANDLE_HIT_RADIUS: 38,
  STRING_ERASE_RADIUS: 46,
  STRING_PLUCK_COOLDOWN_MS: 80,
  MAX_STRINGS: 24,

  // Ritim pedleri
  DRUM_HIT_COOLDOWN_MS: 95,

  // Parçacık alanı
  PARTICLE_COUNT: 420,

  // UI
  FULLSCREEN: false,
  SHOW_TELEMETRY: true,
  SHOW_HELP: false,
  BLEND_ALPHA: 0.72,
} as const;

export interface ProfileSettings {
  label: string;
  /** MediaPipe tespit genişliği — en-boy oranı korunarak yükseklik otomatik hesaplanır (0 = doğal) */
  detectMaxWidth: number;
  /** One Euro Filter parametreleri */
  minCutoff: number;
  beta: number;
  /** Hızlı harekette minimal ileri tahmin süresi (sn) */
  leadSec: number;
  /** Parçacık sayısı */
  particleCount: number;
}

export const PERFORMANCE_PROFILES: Record<PerformanceProfile, ProfileSettings> = {
  turbo: {
    label: 'Turbo',
    detectMaxWidth: 480,
    minCutoff: 2.2,
    beta: 0.065,
    leadSec: 0.008,
    particleCount: 280,
  },
  balanced: {
    label: 'Dengeli',
    detectMaxWidth: 640,
    minCutoff: 1.85,
    beta: 0.05,
    leadSec: 0.005,
    particleCount: 420,
  },
  detail: {
    label: 'Detay',
    detectMaxWidth: 0,
    minCutoff: 1.4,
    beta: 0.035,
    leadSec: 0.003,
    particleCount: 520,
  },
};

export const PALETTE_PRESETS: PalettePreset[] = [
  { id: 'solar', label: 'Altın', primary: '#f5b942', secondary: '#8b7cf6' },
  { id: 'aurora', label: 'Kuzey', primary: '#38bdf8', secondary: '#34d399' },
  { id: 'ember', label: 'Kor', primary: '#fb7185', secondary: '#f59e0b' },
  { id: 'mono', label: 'Saf', primary: '#f8fafc', secondary: '#94a3b8' },
];

export const SYMMETRY_OPTIONS = [4, 6, 8, 12] as const;

export const SCALES: Record<ScaleId, { label: string; intervals: number[]; rootMidi: number }> = {
  pentatonic: {
    label: 'Pentatonik',
    intervals: [0, 2, 4, 7, 9],
    rootMidi: 48,
  },
  hijaz: {
    label: 'Hicaz',
    intervals: [0, 1, 4, 5, 7, 8, 10],
    rootMidi: 50,
  },
  minor: {
    label: 'Minör',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    rootMidi: 48,
  },
  dorian: {
    label: 'Doryan',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    rootMidi: 50,
  },
  major: {
    label: 'Majör',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    rootMidi: 48,
  },
};

export const INSTRUMENTS: Array<{ id: InstrumentId; label: string }> = [
  { id: 'harp', label: 'Arp' },
  { id: 'glass', label: 'Cam' },
  { id: 'analog', label: 'Analog' },
  { id: 'bass', label: 'Bas' },
];

export const STRING_PRESETS: Array<{ id: StringPresetId; label: string }> = [
  { id: 'harp', label: 'Arp' },
  { id: 'fan', label: 'Yelpaze' },
  { id: 'ladder', label: 'Paralel' },
];

export const PARTICLE_BEHAVIORS: Array<{ id: ParticleBehavior; label: string }> = [
  { id: 'vortex', label: 'Girdap' },
  { id: 'galaxy', label: 'Galaksi' },
  { id: 'fluid', label: 'Akış' },
];

export const NOTE_COLORS = [
  '#f59e0b',
  '#fb7185',
  '#38bdf8',
  '#34d399',
  '#a78bfa',
  '#facc15',
  '#22d3ee',
  '#f472b6',
];

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
