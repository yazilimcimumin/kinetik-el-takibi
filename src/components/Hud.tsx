import {
  Disc3,
  Download,
  Eraser,
  Eye,
  FlaskConical,
  HelpCircle,
  Maximize2,
  Minimize2,
  MousePointer2,
  Music2,
  PenTool,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  INSTRUMENTS,
  PALETTE_PRESETS,
  PARTICLE_BEHAVIORS,
  PERFORMANCE_PROFILES,
  SCALES,
  STRING_PRESETS,
  SYMMETRY_OPTIONS,
} from '../config';
import type { DrumLayoutId } from '../core/rhythmPads';
import type {
  AppMode,
  BackdropMode,
  GestureType,
  InputSource,
  InstrumentId,
  PalettePreset,
  ParticleBehavior,
  PerformanceProfile,
  ScaleId,
  StringPresetId,
  TelemetrySnapshot,
} from '../types';

export type PointerTool = 'draw' | 'erase' | 'strum' | 'edit';

interface HudProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  inputSource: InputSource;
  telemetry: TelemetrySnapshot;
  showTelemetry: boolean;
  showHelp: boolean;
  onToggleHelp: () => void;
  backdropMode: BackdropMode;
  onCycleBackdrop: () => void;
  profile: PerformanceProfile;
  onCycleProfile: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  palette: PalettePreset;
  onPaletteChange: (palette: PalettePreset) => void;
  brushSize: number;
  onBrushSizeChange: (size: number) => void;
  symmetryOrder: number;
  onSymmetryChange: (n: number) => void;
  pointerTool: PointerTool;
  onPointerToolChange: (tool: PointerTool) => void;
  onClear: () => void;
  onExportPng: () => void;
  instrument: InstrumentId;
  onInstrumentChange: (instrument: InstrumentId) => void;
  scale: ScaleId;
  onScaleChange: (scale: ScaleId) => void;
  onLoadPreset: (preset: StringPresetId) => void;
  drumLayout: DrumLayoutId;
  onDrumLayoutChange: (layout: DrumLayoutId) => void;
  particleBehavior: ParticleBehavior;
  onParticleBehaviorChange: (behavior: ParticleBehavior) => void;
  onSupernova: () => void;
  onRetryCamera: () => void;
  delegateLabel: string | null;
  showBeta: boolean;
  betaActiveCount: number;
  onToggleBeta: () => void;
}

const GESTURE_LABELS: Record<GestureType, string> = {
  idle: 'Hazır',
  pinch: 'Tutma',
  point: 'İşaret',
  erase: 'Silgi',
  resize: 'Kalınlık',
  fist: 'PNG',
};

const BACKDROP_LABELS: Record<BackdropMode, string> = {
  camera: 'Kamera',
  dim: 'Loş',
  void: 'Uzay',
};

export function Hud({
  mode,
  onModeChange,
  inputSource,
  telemetry,
  showTelemetry,
  showHelp,
  onToggleHelp,
  backdropMode,
  onCycleBackdrop,
  profile,
  onCycleProfile,
  isMuted,
  onToggleMute,
  isFullscreen,
  onToggleFullscreen,
  palette,
  onPaletteChange,
  brushSize,
  onBrushSizeChange,
  symmetryOrder,
  onSymmetryChange,
  pointerTool,
  onPointerToolChange,
  onClear,
  onExportPng,
  instrument,
  onInstrumentChange,
  scale,
  onScaleChange,
  onLoadPreset,
  drumLayout,
  onDrumLayoutChange,
  particleBehavior,
  onParticleBehaviorChange,
  onSupernova,
  onRetryCamera,
  delegateLabel,
  showBeta,
  betaActiveCount,
  onToggleBeta,
}: HudProps) {
  return (
    <>
      {/* Üst sol: Sade telemetri */}
      {showTelemetry && (
        <div className="hud-telemetry" aria-live="off">
          <span className="telemetry-brand">Kinetik</span>
          <span className="telemetry-sep" aria-hidden="true">·</span>
          <span className="telemetry-num">{telemetry.fps.toFixed(0)} FPS</span>
          <span className="telemetry-sep" aria-hidden="true">·</span>
          <span className="telemetry-num">{telemetry.latencyMs.toFixed(1)} ms</span>
          {inputSource === 'camera' && (
            <>
              <span className="telemetry-sep" aria-hidden="true">·</span>
              <span>
                {telemetry.handsDetected > 0
                  ? GESTURE_LABELS[telemetry.activeGesture]
                  : 'El aranıyor'}
              </span>
            </>
          )}
          {(mode === 'music' || mode === 'rhythm') && telemetry.lastNote && (
            <>
              <span className="telemetry-sep" aria-hidden="true">·</span>
              <span className="telemetry-note">{telemetry.lastNote}</span>
            </>
          )}
          {inputSource === 'pointer' && (
            <>
              <span className="telemetry-sep" aria-hidden="true">·</span>
              <span>Fare</span>
            </>
          )}
          {delegateLabel && inputSource === 'camera' && (
            <>
              <span className="telemetry-sep" aria-hidden="true">·</span>
              <span className="telemetry-muted">{delegateLabel}</span>
            </>
          )}
        </div>
      )}

      {/* Üst sağ: Beta Lab + Hız profili + ikon aksiyonlar */}
      <div className="hud-actions">
        <button
          type="button"
          className={`hud-text-btn ${showBeta || betaActiveCount > 0 ? 'is-beta-active' : ''}`}
          onClick={onToggleBeta}
          title="Beta Laboratuvarı"
        >
          <FlaskConical size={13} />
          <span>{betaActiveCount > 0 ? `Beta · ${betaActiveCount}` : 'Beta'}</span>
        </button>

        {inputSource === 'camera' ? (
          <button
            type="button"
            className="hud-text-btn"
            onClick={onCycleProfile}
            title="Hız / Kalite profili (P)"
          >
            <Zap size={13} />
            <span>{PERFORMANCE_PROFILES[profile].label}</span>
          </button>
        ) : (
          <button
            type="button"
            className="hud-text-btn"
            onClick={onRetryCamera}
            title="Kamerayı yeniden dene"
          >
            Kamera
          </button>
        )}

        <button
          type="button"
          className="hud-icon-btn"
          onClick={onCycleBackdrop}
          title={`Arka plan: ${BACKDROP_LABELS[backdropMode]} (B)`}
          aria-label={`Arka plan: ${BACKDROP_LABELS[backdropMode]}`}
        >
          <Eye size={17} />
        </button>
        <button
          type="button"
          className="hud-icon-btn"
          onClick={onToggleMute}
          title={isMuted ? 'Sesi aç' : 'Sesi kapat'}
          aria-label={isMuted ? 'Sesi aç' : 'Sesi kapat'}
        >
          {isMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <button
          type="button"
          className="hud-icon-btn"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Tam ekrandan çık (F)' : 'Tam ekran (F)'}
          aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
        >
          {isFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>
        <button
          type="button"
          className={`hud-icon-btn ${showHelp ? 'is-active' : ''}`}
          onClick={onToggleHelp}
          title="Jest ve kısayol rehberi (I)"
          aria-label="Jest ve kısayol rehberi"
        >
          <HelpCircle size={17} />
        </button>
      </div>

      {/* Alt merkez: 5 Modlu Akıllı Kontrol Çubuğu */}
      <div className="hud-dock-wrap">
        <div className="hud-dock" role="toolbar" aria-label="Araç çubuğu">
          <div className="dock-segment">
            <button
              type="button"
              className={`seg-btn ${mode === 'draw' ? 'is-active' : ''}`}
              onClick={() => onModeChange('draw')}
              title="Kinetik Çizim (1)"
            >
              <PenTool size={13} />
              <span>Çizim</span>
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === 'mandala' ? 'is-active' : ''}`}
              onClick={() => onModeChange('mandala')}
              title="Simetri Mandala (2)"
            >
              <Sparkles size={13} />
              <span>Mandala</span>
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === 'music' ? 'is-active' : ''}`}
              onClick={() => onModeChange('music')}
              title="Nota Telleri (3)"
            >
              <Music2 size={13} />
              <span>Müzik</span>
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === 'rhythm' ? 'is-active' : ''}`}
              onClick={() => onModeChange('rhythm')}
              title="Hava Davulu (4)"
            >
              <Disc3 size={13} />
              <span>Ritim</span>
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === 'particles' ? 'is-active' : ''}`}
              onClick={() => onModeChange('particles')}
              title="Parçacık Girdabı (5)"
            >
              <Zap size={13} />
              <span>Parçacık</span>
            </button>
          </div>

          <span className="dock-divider" aria-hidden="true" />

          {(mode === 'draw' || mode === 'mandala') && (
            <>
              <div className="dock-swatches" aria-label="Renk paleti">
                {PALETTE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`swatch-btn ${palette.id === p.id ? 'is-active' : ''}`}
                    style={{
                      background: `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary} 50%)`,
                    }}
                    title={p.label}
                    aria-label={`Palet: ${p.label}`}
                    onClick={() => onPaletteChange(p)}
                  />
                ))}
              </div>

              {mode === 'mandala' && (
                <select
                  className="dock-select"
                  value={symmetryOrder}
                  onChange={(e) => onSymmetryChange(Number(e.target.value))}
                  aria-label="Simetri ekseni sayısı"
                >
                  {SYMMETRY_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n}x
                    </option>
                  ))}
                </select>
              )}

              <label className="dock-slider" title="Fırça kalınlığı">
                <span className="slider-val">{Math.round(brushSize)}</span>
                <input
                  type="range"
                  min={2}
                  max={38}
                  step={1}
                  value={brushSize}
                  onChange={(e) => onBrushSizeChange(Number(e.target.value))}
                />
              </label>

              <button
                type="button"
                className={`dock-btn ${pointerTool === 'erase' ? 'is-active' : ''}`}
                onClick={() =>
                  onPointerToolChange(pointerTool === 'erase' ? 'draw' : 'erase')
                }
                title="Silgi (E)"
              >
                <Eraser size={15} />
              </button>

              <button
                type="button"
                className="dock-btn"
                onClick={onExportPng}
                title="PNG dışa aktar (S)"
              >
                <Download size={15} />
              </button>

              <button
                type="button"
                className="dock-btn dock-btn-danger"
                onClick={onClear}
                title="Tuvali temizle (C)"
              >
                <Trash2 size={15} />
              </button>
            </>
          )}

          {mode === 'music' && (
            <>
              {inputSource === 'pointer' && (
                <div className="dock-segment">
                  <button
                    type="button"
                    className={`seg-btn ${pointerTool === 'strum' ? 'is-active' : ''}`}
                    onClick={() => onPointerToolChange('strum')}
                  >
                    <Music2 size={13} />
                    <span>Çal</span>
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${pointerTool === 'edit' ? 'is-active' : ''}`}
                    onClick={() => onPointerToolChange('edit')}
                  >
                    <MousePointer2 size={13} />
                    <span>Tel</span>
                  </button>
                </div>
              )}

              <select
                className="dock-select"
                value={instrument}
                onChange={(e) => onInstrumentChange(e.target.value as InstrumentId)}
                aria-label="Ses tipi"
              >
                {INSTRUMENTS.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.label}
                  </option>
                ))}
              </select>

              <select
                className="dock-select"
                value={scale}
                onChange={(e) => onScaleChange(e.target.value as ScaleId)}
                aria-label="Müzik gamı"
              >
                {(Object.keys(SCALES) as ScaleId[]).map((id) => (
                  <option key={id} value={id}>
                    {SCALES[id].label}
                  </option>
                ))}
              </select>

              <div className="dock-presets">
                {STRING_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="dock-btn"
                    onClick={() => onLoadPreset(preset.id)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="dock-btn dock-btn-danger"
                onClick={onClear}
                title="Tüm telleri temizle (C)"
              >
                <Trash2 size={15} />
              </button>
            </>
          )}

          {mode === 'rhythm' && (
            <>
              <div className="dock-segment">
                <button
                  type="button"
                  className={`seg-btn ${drumLayout === 'classic' ? 'is-active' : ''}`}
                  onClick={() => onDrumLayoutChange('classic')}
                >
                  6 Ped
                </button>
                <button
                  type="button"
                  className={`seg-btn ${drumLayout === 'pro' ? 'is-active' : ''}`}
                  onClick={() => onDrumLayoutChange('pro')}
                >
                  8 Ped
                </button>
              </div>
              <button
                type="button"
                className="dock-btn dock-btn-danger"
                onClick={onClear}
                title="Efektleri temizle (C)"
              >
                <Trash2 size={15} />
              </button>
            </>
          )}

          {mode === 'particles' && (
            <>
              <div className="dock-segment">
                {PARTICLE_BEHAVIORS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`seg-btn ${particleBehavior === b.id ? 'is-active' : ''}`}
                    onClick={() => onParticleBehaviorChange(b.id)}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <button type="button" className="dock-btn" onClick={onSupernova}>
                Patlama
              </button>
            </>
          )}
        </div>
      </div>

      {/* Rehber Çekmecesi */}
      {showHelp && (
        <aside className="help-sheet" aria-label="Jest ve kısayol rehberi">
          <div className="help-head">
            <h2 className="help-title">Hareketler ve Kısayollar</h2>
            <button
              type="button"
              className="hud-icon-btn"
              onClick={onToggleHelp}
              aria-label="Kapat"
            >
              <X size={16} />
            </button>
          </div>

          <div className="help-section">
            <div className="help-label">Çizim ve Mandala</div>
            <div className="help-row">
              <span>Pinch (Tutma)</span>
              <span>Derinlik duyarlı çizim</span>
            </div>
            <div className="help-row">
              <span>İşaret + Orta</span>
              <span>Kalınlık ayarı</span>
            </div>
            <div className="help-row">
              <span>Açık avuç / Yumruk</span>
              <span>Silgi / PNG kaydet</span>
            </div>
          </div>

          <div className="help-section">
            <div className="help-label">Müzik, Ritim ve Parçacık</div>
            <div className="help-row">
              <span>Müzik</span>
              <span>Pinch tel ger, tek parmakla çal</span>
            </div>
            <div className="help-row">
              <span>Ritim</span>
              <span>Havada pedlere hız duyarlı vur</span>
            </div>
            <div className="help-row">
              <span>Parçacık</span>
              <span>Pinch kara delik, hızlı savur patlat</span>
            </div>
          </div>

          <div className="help-section">
            <div className="help-label">Hızlı Tuşlar</div>
            <div className="help-row">
              <span>1 – 5 / M</span>
              <span>Modlar arası anında geç</span>
            </div>
            <div className="help-row">
              <span>P</span>
              <span>Hız profili (Turbo / Dengeli / Detay)</span>
            </div>
            <div className="help-row">
              <span>S / E / C / B</span>
              <span>PNG / Silgi / Temizle / Arka plan</span>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}
