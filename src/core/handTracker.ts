/** MediaPipe Hand Landmarker — Dinamik Çözünürlük Düşürme ve Sıfır-Kopya Optimizasyon */
import {
  FilesetResolver,
  HandLandmarker,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import { PERFORMANCE_PROFILES } from '../config';
import type { PerformanceProfile } from '../types';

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

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private lastVideoTime = -1;
  private delegateName: 'GPU' | 'CPU' = 'GPU';
  private profile: PerformanceProfile = 'turbo';

  // Küçük tespit kanvası: 1080p webkameralarda bile GPU/WASM aktarım süresini 4-6x düşürür
  private readonly inputCanvas: HTMLCanvasElement;
  private readonly inputCtx: CanvasRenderingContext2D | null;

  constructor() {
    this.inputCanvas = document.createElement('canvas');
    this.inputCanvas.width = 320;
    this.inputCanvas.height = 180;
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
    if (
      cfg.detectWidth > 0 &&
      cfg.detectHeight > 0 &&
      this.inputCtx &&
      video.videoWidth > cfg.detectWidth
    ) {
      if (
        this.inputCanvas.width !== cfg.detectWidth ||
        this.inputCanvas.height !== cfg.detectHeight
      ) {
        this.inputCanvas.width = cfg.detectWidth;
        this.inputCanvas.height = cfg.detectHeight;
      }
      this.inputCtx.drawImage(video, 0, 0, cfg.detectWidth, cfg.detectHeight);
      source = this.inputCanvas;
    }

    const results = this.landmarker.detectForVideo(source, timestampMs);
    const inferenceMs = performance.now() - startMs;

    const hands = results.landmarks;
    if (!hands || hands.length === 0) {
      return { hands: [], inferenceMs };
    }

    // Zero-allocation mirroring: yeni nesne oluşturmadan yerinde aynala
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
