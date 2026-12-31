/**
 * Yüksek Doğruluklu Jest Algılama Motoru
 * - El boyutundan bağımsız (scale-invariant) pinch ve parmak aralığı oranları
 * - Eklem açısı (dot product) doğrulaması ile sıfır sahte açık-avuç silgisi
 * - Açık avuç silgi ve yumruk PNG export için zamansal doğrulama (debounce)
 * - One Euro Filter ile titremesiz düşük gecikme
 */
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

/** Üç eklem noktası arasındaki doğruluk kosinüsü: düz parmak ~0.85–1.0, bükülü <0.55 */
function fingerStraightness(
  mcp: NormalizedLandmark,
  pip: NormalizedLandmark,
  tip: NormalizedLandmark,
): number {
  const v1x = pip.x - mcp.x;
  const v1y = pip.y - mcp.y;
  const v2x = tip.x - pip.x;
  const v2y = tip.y - pip.y;
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);
  if (l1 < 1e-5 || l2 < 1e-5) return 0;
  return (v1x * v2x + v1y * v2y) / (l1 * l2);
}

export class GestureDetector {
  private readonly indexFilters = new Map<number, OneEuroPointFilter>();
  private readonly palmFilters = new Map<number, OneEuroPointFilter>();
  private readonly pinchingState = new Map<number, boolean>();
  private readonly eraseStartMs = new Map<number, number>();
  private readonly fistStartMs = new Map<number, number>();
  private readonly fistExported = new Map<number, boolean>();

  private profile: PerformanceProfile = 'balanced';

  setProfile(profile: PerformanceProfile): void {
    this.profile = profile;
    const cfg = PERFORMANCE_PROFILES[profile];
    for (const f of this.indexFilters.values()) {
      f.setParams(cfg.minCutoff, cfg.beta);
    }
    for (const f of this.palmFilters.values()) {
      f.setParams(cfg.minCutoff * 0.78, cfg.beta * 0.78);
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
        isPalm ? cfg.minCutoff * 0.78 : cfg.minCutoff,
        isPalm ? cfg.beta * 0.78 : cfg.beta,
      );
      map.set(handId, f);
    }
    return f;
  }

  /** Sıkı parmak açıklığı testi: hem uzunluk oranı hem eklem düzlüğü gerekir */
  private isFingerStrictlyExtended(
    landmarks: NormalizedLandmark[],
    mcpIdx: number,
    pipIdx: number,
    tipIdx: number,
  ): boolean {
    const wrist = landmarks[0];
    const mcp = landmarks[mcpIdx];
    const pip = landmarks[pipIdx];
    const tip = landmarks[tipIdx];
    if (!wrist || !mcp || !pip || !tip) return false;

    const wristToTip = dist2D(wrist.x, wrist.y, tip.x, tip.y);
    const wristToPip = dist2D(wrist.x, wrist.y, pip.x, pip.y);
    const wristToMcp = dist2D(wrist.x, wrist.y, mcp.x, mcp.y);
    const straight = fingerStraightness(mcp, pip, tip);

    return (
      wristToTip > wristToPip * 1.2 &&
      wristToTip > wristToMcp * 1.56 &&
      straight > 0.62
    );
  }

  /** Parmak kesinlikle kapalı mı? (yumruk ve zafer işareti için) */
  private isFingerCurled(
    landmarks: NormalizedLandmark[],
    mcpIdx: number,
    pipIdx: number,
    tipIdx: number,
  ): boolean {
    const wrist = landmarks[0];
    const mcp = landmarks[mcpIdx];
    const pip = landmarks[pipIdx];
    const tip = landmarks[tipIdx];
    if (!wrist || !mcp || !pip || !tip) return false;

    const wristToTip = dist2D(wrist.x, wrist.y, tip.x, tip.y);
    const wristToPip = dist2D(wrist.x, wrist.y, pip.x, pip.y);
    const straight = fingerStraightness(mcp, pip, tip);

    return wristToTip < wristToPip * 1.12 || straight < 0.35;
  }

  /** Açık avuç için başparmağın yana gerçekten açılmış olması gerekir */
  private isThumbWideOpen(
    landmarks: NormalizedLandmark[],
    palmScale: number,
  ): boolean {
    const thumbCmc = landmarks[1];
    const thumbMcp = landmarks[2];
    const thumbTip = landmarks[4];
    const indexMcp = landmarks[5];
    const pinkyMcp = landmarks[17];
    if (!thumbCmc || !thumbMcp || !thumbTip || !indexMcp || !pinkyMcp) {
      return false;
    }

    const straight = fingerStraightness(thumbCmc, thumbMcp, thumbTip);
    const awayFromIndex =
      dist2D(thumbTip.x, thumbTip.y, indexMcp.x, indexMcp.y) / palmScale;
    const awayFromPinky =
      dist2D(thumbTip.x, thumbTip.y, pinkyMcp.x, pinkyMcp.y) / palmScale;

    return straight > 0.5 && awayFromIndex > 0.58 && awayFromPinky > 1.05;
  }

  processHand(
    handId: number,
    landmarks: NormalizedLandmark[],
    nowMs: number,
    allowFistExport: boolean,
  ): HandGestureState | null {
    const wrist = landmarks[0];
    const thumbTip = landmarks[4];
    const indexMcp = landmarks[5];
    const indexTip = landmarks[8];
    const middleMcp = landmarks[9];
    const middleTip = landmarks[12];
    const ringTip = landmarks[16];
    const pinkyMcp = landmarks[17];
    const pinkyTip = landmarks[20];

    if (
      !wrist ||
      !thumbTip ||
      !indexMcp ||
      !indexTip ||
      !middleMcp ||
      !middleTip ||
      !ringTip ||
      !pinkyMcp ||
      !pinkyTip
    ) {
      return null;
    }

    // Elin ekrandaki fiziksel ölçeği (kameraya yakın/uzak mesafeyi normalize eder)
    const palmScale = Math.max(
      0.06,
      dist2D(wrist.x, wrist.y, middleMcp.x, middleMcp.y),
    );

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
    ).filter(rawPalmX, rawPalmY, nowMs, cfg.leadSec * 0.5);

    const pinchRaw = dist2D(indexTip.x, indexTip.y, thumbTip.x, thumbTip.y);
    const pinchRatio = pinchRaw / palmScale;
    const spreadRatio =
      dist2D(indexTip.x, indexTip.y, middleTip.x, middleTip.y) / palmScale;

    // Ölçekten bağımsız hysteresis ile net pinch
    const wasPinching = this.pinchingState.get(handId) ?? false;
    const isPinching = wasPinching
      ? pinchRatio < Config.PINCH_RATIO_EXIT
      : pinchRatio < Config.PINCH_RATIO_ENTER;
    this.pinchingState.set(handId, isPinching);

    const indexOpen = this.isFingerStrictlyExtended(landmarks, 5, 6, 8);
    const middleOpen = this.isFingerStrictlyExtended(landmarks, 9, 10, 12);
    const ringOpen = this.isFingerStrictlyExtended(landmarks, 13, 14, 16);
    const pinkyOpen = this.isFingerStrictlyExtended(landmarks, 17, 18, 20);

    const indexCurled = this.isFingerCurled(landmarks, 5, 6, 8);
    const middleCurled = this.isFingerCurled(landmarks, 9, 10, 12);
    const ringCurled = this.isFingerCurled(landmarks, 13, 14, 16);
    const pinkyCurled = this.isFingerCurled(landmarks, 17, 18, 20);

    const thumbWide = this.isThumbWideOpen(landmarks, palmScale);

    // Açık avuçta komşu parmakların da birbirinden biraz ayrık olması gerekir
    const fingersSpread =
      dist2D(indexTip.x, indexTip.y, pinkyTip.x, pinkyTip.y) / palmScale > 0.72;

    const isWideOpenPalm =
      !isPinching &&
      pinchRatio > 0.58 &&
      thumbWide &&
      indexOpen &&
      middleOpen &&
      ringOpen &&
      pinkyOpen &&
      fingersSpread;

    const isVictory =
      !isPinching && indexOpen && middleOpen && ringCurled && pinkyCurled;

    const isPoint =
      !isPinching && indexOpen && middleCurled && ringCurled && pinkyCurled;

    const isFist =
      !isPinching &&
      indexCurled &&
      middleCurled &&
      ringCurled &&
      pinkyCurled &&
      !thumbWide;

    let gesture: GestureType = 'idle';
    let eraseProgress = 0;

    if (isPinching) {
      gesture = 'pinch';
      this.eraseStartMs.delete(handId);
    } else if (isWideOpenPalm) {
      // Zamansal doğrulama: kazara silmeyi tamamen engeller!
      let start = this.eraseStartMs.get(handId);
      if (start === undefined) {
        start = nowMs;
        this.eraseStartMs.set(handId, start);
      }
      eraseProgress = Math.min(1, (nowMs - start) / Config.ERASE_HOLD_MS);
      if (eraseProgress >= 1) {
        gesture = 'erase';
      } else {
        gesture = 'idle';
      }
    } else {
      this.eraseStartMs.delete(handId);
      if (isVictory) {
        gesture = 'resize';
      } else if (isPoint) {
        gesture = 'point';
      } else if (isFist) {
        gesture = 'fist';
      }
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
      const elapsed = nowMs - start;
      if (elapsed > Config.FIST_HOLD_MS) {
        exportProgress = Math.min(
          1,
          (elapsed - Config.FIST_HOLD_MS) /
            (Config.FIST_EXPORT_HOLD_MS - Config.FIST_HOLD_MS),
        );
      }
      if (elapsed >= Config.FIST_EXPORT_HOLD_MS && !this.fistExported.get(handId)) {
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
      pinchDistance: pinchRatio,
      spreadDistance: spreadRatio,
      eraseProgress,
      exportProgress,
      exportTriggered,
    };
  }

  clearHand(handId: number): void {
    this.indexFilters.delete(handId);
    this.palmFilters.delete(handId);
    this.pinchingState.delete(handId);
    this.eraseStartMs.delete(handId);
    this.fistStartMs.delete(handId);
    this.fistExported.delete(handId);
  }

  clearAll(): void {
    this.indexFilters.clear();
    this.palmFilters.clear();
    this.pinchingState.clear();
    this.eraseStartMs.clear();
    this.fistStartMs.clear();
    this.fistExported.clear();
  }
}
