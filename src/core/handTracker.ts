/** MediaPipe Hand Landmarker — En-Boy Oranı Koruyan Düşük Gecikmeli Takip */
import {
  FilesetResolver,
  HandLandmarker,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import { PERFORMANCE_PROFILES } from '../config';
import type { PerformanceProfile, VideoRect } from '../types';

export interface HandTrackerOptions {
  wasmUrl: string;
  modelUrl: string;
  maxHands: number;
  minDetectionConfidence: number;
  minPresenceConfidence: number;
  minTrackingConfidence: number;
  profile: PerformanceProfile;
}

export interface TrackerResult {
  hands: NormalizedLandmark[][];
  inferenceMs: number;
}

/**
 * Video görüntüsünü oran bozulmadan (cover) kanvasa sığdırma dikdörtgeni hesaplar.
 * Hem kamera görüntüsü hem de el koordinatları bu tek dikdörtgenle eşlendiğinde
 * iskelet çizgileri parmakların üstüne piksel hassasiyetinde oturur.
 */
export function computeVideoRect(
  videoWidth: number,
  videoHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): VideoRect {
  if (videoWidth <= 0 || videoHeight <= 0) {
    return { x: 0, y: 0, w: canvasWidth, h: canvasHeight };
  }
  const videoAspect = videoWidth / videoHeight;
  const canvasAspect = canvasWidth / canvasHeight;

  let w = canvasWidth;
  let h = canvasHeight;
  let x = 0;
  let y = 0;

  if (canvasAspect > videoAspect) {
    // Kanvas daha geniş -> genişliğe sığdır, üst/alttan simetrik kırp
    w = canvasWidth;
    h = canvasWidth / videoAspect;
    y = (canvasHeight - h) * 0.5;
  } else {
    // Kanvas daha dar/uzun -> yüksekliğe sığdır, sağ/soldan simetrik kırp
    h = canvasHeight;
    w = canvasHeight * videoAspect;
    x = (canvasWidth - w) * 0.5;
  }

  return { x, y, w, h };
}

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private lastVideoTime = -1;
  private delegateName: 'GPU' | 'CPU' = 'GPU';
  private profile: PerformanceProfile = 'balanced';

  private readonly inputCanvas: HTMLCanvasElement;
  private readonly inputCtx: CanvasRenderingContext2D | null;

  constructor() {
    this.inputCanvas = document.createElement('canvas');
    this.inputCanvas.width = 640;
    this.inputCanvas.height = 360;
    this.inputCtx = this.inputCanvas.getContext('2d', {
      alpha: false,
      willReadFrequently: false,
    });
  }

  async init(options: HandTrackerOptions): Promise<'GPU' | 'CPU'> {
    this.profile = options.profile;
    const vision = await FilesetResolver.forVisionTasks(options.wasmUrl);

    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: options.modelUrl,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: options.maxHands,
        minHandDetectionConfidence: options.minDetectionConfidence,
        minHandPresenceConfidence: options.minPresenceConfidence,
        minTrackingConfidence: options.minTrackingConfidence,
      });
      this.delegateName = 'GPU';
    } catch {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: options.modelUrl,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: options.maxHands,
        minHandDetectionConfidence: options.minDetectionConfidence,
        minHandPresenceConfidence: options.minPresenceConfidence,
        minTrackingConfidence: options.minTrackingConfidence,
      });
      this.delegateName = 'CPU';
    }

    return this.delegateName;
  }

  setProfile(profile: PerformanceProfile): void {
    this.profile = profile;
  }

  getDelegate(): 'GPU' | 'CPU' {
    return this.delegateName;
  }

  process(
    video: HTMLVideoElement,
    timestampMs: number,
  ): TrackerResult | null {
    if (!this.landmarker || video.readyState < 2) return null;
    if (video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = video.currentTime;

    const startMs = performance.now();
    const cfg = PERFORMANCE_PROFILES[this.profile];

    let source: HTMLVideoElement | HTMLCanvasElement = video;
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    // En-boy oranını %100 koruyarak ölçekle (asla eli basıklaştırıp bozmaz!)
    if (cfg.detectMaxWidth > 0 && this.inputCtx && vw > cfg.detectMaxWidth && vh > 0) {
      const targetW = cfg.detectMaxWidth;
      const targetH = Math.max(120, Math.round((vw > 0 ? vh / vw : 0.75) * targetW));
      if (this.inputCanvas.width !== targetW || this.inputCanvas.height !== targetH) {
        this.inputCanvas.width = targetW;
        this.inputCanvas.height = targetH;
      }
      this.inputCtx.drawImage(video, 0, 0, targetW, targetH);
      source = this.inputCanvas;
    }

    const results = this.landmarker.detectForVideo(source, timestampMs);
    const inferenceMs = performance.now() - startMs;

    const hands = results.landmarks;
    if (!hands || hands.length === 0) {
      return { hands: [], inferenceMs };
    }

    // Yerinde (zero-allocation) yatay aynalama
    for (let h = 0; h < hands.length; h++) {
      const hand = hands[h];
      for (let i = 0; i < hand.length; i++) {
        hand[i].x = 1 - hand[i].x;
      }
    }

    return { hands, inferenceMs };
  }

  close(): void {
    this.landmarker?.close();
    this.landmarker = null;
  }
}
