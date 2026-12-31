/** Ultra Düşük Gecikmeli Jest Algılama Motoru (One Euro Filter + İleri Tahmin) */
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { Config, PERFORMANCE_PROFILES } from '../config';
import type {
  GestureType,
  HandGestureState,
  PerformanceProfile,
} from '../types';
import { OneEuroPointFilter } from './oneEuroFilter';

function dist2D(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export class GestureDetector {
  private readonly pinchThreshold: number;
  private readonly releaseThreshold: number;

  private readonly indexFilters = new Map<number, OneEuroPointFilter>();
  private readonly palmFilters = new Map<number, OneEuroPointFilter>();
  private readonly pinchingState = new Map<number, boolean>();
  private readonly fistStartMs = new Map<number, number>();
  private readonly fistExported = new Map<number, boolean>();

  private profile: PerformanceProfile = 'turbo';

  constructor(pinchThreshold: number = Config.PINCH_THRESHOLD) {
    this.pinchThreshold = pinchThreshold;
    this.releaseThreshold = Config.PINCH_RELEASE_THRESHOLD;
  }

  setProfile(profile: PerformanceProfile): void {
    this.profile = profile;
    const cfg = PERFORMANCE_PROFILES[profile];
    for (const f of this.indexFilters.values()) {
      f.setParams(cfg.minCutoff, cfg.beta);
    }
    for (const f of this.palmFilters.values()) {
      f.setParams(cfg.minCutoff * 0.8, cfg.beta * 0.8);
    }
  }

  private getFilter(
    map: Map<number, OneEuroPointFilter>,
    handId: number,
    isPalm: boolean,
  ): OneEuroPointFilter {
    let f = map.get(handId);
    if (!f) {
      const cfg = PERFORMANCE_PROFILES[this.profile];
      f = new OneEuroPointFilter(
        isPalm ? cfg.minCutoff * 0.8 : cfg.minCutoff,
        isPalm ? cfg.beta * 0.8 : cfg.beta,
      );
      map.set(handId, f);
    }
    return f;
  }

  private isFingerExtended(
    landmarks: NormalizedLandmark[],
    tipIdx: number,
    pipIdx: number,
  ): boolean {
    const wrist = landmarks[0];
    const tip = landmarks[tipIdx];
    const pip = landmarks[pipIdx];
    if (!wrist || !tip || !pip) return false;
    return (
      dist2D(wrist.x, wrist.y, tip.x, tip.y) >
      dist2D(wrist.x, wrist.y, pip.x, pip.y) * 1.11
    );
  }

  private isThumbExtended(landmarks: NormalizedLandmark[]): boolean {
    const thumbTip = landmarks[4];
    const indexMcp = landmarks[5];
    const pinkyMcp = landmarks[17];
    if (!thumbTip || !indexMcp || !pinkyMcp) return false;
    const palmScale = Math.max(
      dist2D(indexMcp.x, indexMcp.y, pinkyMcp.x, pinkyMcp.y),
      0.05,
    );
    return dist2D(thumbTip.x, thumbTip.y, indexMcp.x, indexMcp.y) > palmScale * 0.6;
  }

  processHand(
    handId: number,
    landmarks: NormalizedLandmark[],
    nowMs: number,
    allowFistExport: boolean,
  ): HandGestureState | null {
    const wrist = landmarks[0];
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const middleTip = landmarks[12];
    const middleMcp = landmarks[9];
    const pinkyMcp = landmarks[17];
    const indexMcp = landmarks[5];

    if (
      !wrist ||
      !thumbTip ||
      !indexTip ||
      !middleTip ||
      !middleMcp ||
      !pinkyMcp ||
      !indexMcp
    ) {
      return null;
    }

    const cfg = PERFORMANCE_PROFILES[this.profile];

    const indexFiltered = this.getFilter(
      this.indexFilters,
      handId,
      false,
    ).filter(indexTip.x, indexTip.y, nowMs, cfg.leadSec);

    const rawPalmX = (wrist.x + indexMcp.x + middleMcp.x + pinkyMcp.x) * 0.25;
    const rawPalmY = (wrist.y + indexMcp.y + middleMcp.y + pinkyMcp.y) * 0.25;
    const palmFiltered = this.getFilter(
      this.palmFilters,
      handId,
      true,
    ).filter(rawPalmX, rawPalmY, nowMs, cfg.leadSec * 0.6);

    const pinchDistance = dist2D(indexTip.x, indexTip.y, thumbTip.x, thumbTip.y);
    const spreadDistance = dist2D(indexTip.x, indexTip.y, middleTip.x, middleTip.y);

    // Hysteresis ile titremesiz ve hızlı pinch algılama
    const wasPinching = this.pinchingState.get(handId) ?? false;
    const isPinching = wasPinching
      ? pinchDistance < this.releaseThreshold
      : pinchDistance < this.pinchThreshold;
    this.pinchingState.set(handId, isPinching);

    const thumbUp = this.isThumbExtended(landmarks);
    const indexUp = this.isFingerExtended(landmarks, 8, 6);
    const middleUp = this.isFingerExtended(landmarks, 12, 10);
    const ringUp = this.isFingerExtended(landmarks, 16, 14);
    const pinkyUp = this.isFingerExtended(landmarks, 20, 18);

    const extendedCount =
      (indexUp ? 1 : 0) +
      (middleUp ? 1 : 0) +
      (ringUp ? 1 : 0) +
      (pinkyUp ? 1 : 0);

    let gesture: GestureType = 'idle';
    if (isPinching) {
      gesture = 'pinch';
    } else if (extendedCount === 4 && thumbUp) {
      gesture = 'erase';
    } else if (indexUp && middleUp && !ringUp && !pinkyUp) {
      gesture = 'resize';
    } else if (indexUp && !middleUp && !ringUp && !pinkyUp) {
      gesture = 'point';
    } else if (extendedCount === 0 && !thumbUp) {
      gesture = 'fist';
    }

    let exportProgress = 0;
    let exportTriggered = false;
    if (gesture === 'fist' && allowFistExport) {
      let start = this.fistStartMs.get(handId);
      if (start === undefined) {
        start = nowMs;
        this.fistStartMs.set(handId, start);
        this.fistExported.set(handId, false);
      }
      exportProgress = Math.min(1, (nowMs - start) / Config.FIST_EXPORT_HOLD_MS);
      if (exportProgress >= 1 && !this.fistExported.get(handId)) {
        exportTriggered = true;
        this.fistExported.set(handId, true);
      }
    } else {
      this.fistStartMs.delete(handId);
      this.fistExported.delete(handId);
    }

    return {
      handId,
      gesture,
      indexPos: { x: indexFiltered.x, y: indexFiltered.y },
      indexVel: { x: indexFiltered.vx, y: indexFiltered.vy },
      thumbPos: { x: thumbTip.x, y: thumbTip.y },
      pinchCenter: {
        x: (indexFiltered.x + thumbTip.x) * 0.5,
        y: (indexFiltered.y + thumbTip.y) * 0.5,
      },
      palmCenter: { x: palmFiltered.x, y: palmFiltered.y },
      depth: indexTip.z,
      pinchDistance,
      spreadDistance,
      exportProgress,
      exportTriggered,
    };
  }

  clearHand(handId: number): void {
    this.indexFilters.delete(handId);
    this.palmFilters.delete(handId);
    this.pinchingState.delete(handId);
    this.fistStartMs.delete(handId);
    this.fistExported.delete(handId);
  }

  clearAll(): void {
    this.indexFilters.clear();
    this.palmFilters.clear();
    this.pinchingState.clear();
    this.fistStartMs.clear();
    this.fistExported.clear();
  }
}
