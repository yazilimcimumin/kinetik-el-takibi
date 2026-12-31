/**
 * Kinetik El İskelet Takibi — 5 Modlu Ultra Düşük Gecikmeli Etkileşim Platformu
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { LoopEngine } from './audio/loopEngine';
import { MidiEngine, type MidiPortInfo } from './audio/midiEngine';
import { SynthEngine } from './audio/synthEngine';
import { BetaPanel, BetaStrip } from './components/BetaPanel';
import { Hud, type PointerTool } from './components/Hud';
import { Config, PALETTE_PRESETS, PERFORMANCE_PROFILES } from './config';
import { KineticCanvas } from './core/canvas';
import { HandTracker, computeVideoRect } from './core/handTracker';
import { ParticleField, type FieldAttractor } from './core/particleField';
import { Renderer } from './core/renderer';
import { RhythmPads, type DrumLayoutId } from './core/rhythmPads';
import { StringInstrument } from './core/stringInstrument';
import { PerformanceRecorder } from './core/videoRecorder';
import { GestureDetector } from './logic/gestureDetector';
import type {
  AppMode,
  BackdropMode,
  BetaFlags,
  CameraStatus,
  HandGestureState,
  InputSource,
  InstrumentId,
  PalettePreset,
  ParticleBehavior,
  PerformanceProfile,
  Point2D,
  ScaleId,
  StringPresetId,
  TelemetrySnapshot,
  TrailPoint,
} from './types';

const BETA_STORAGE_KEY = 'kinetik_beta_flags_v1';
const DEFAULT_BETA_FLAGS: BetaFlags = {
  chordEngine: false,
  dualHandMod: false,
  looper: false,
  webMidi: false,
  videoRecorder: false,
};

function loadInitialBetaFlags(): BetaFlags {
  try {
    const raw = localStorage.getItem(BETA_STORAGE_KEY);
    if (!raw) return DEFAULT_BETA_FLAGS;
    const parsed = JSON.parse(raw) as Partial<BetaFlags>;
    return {
      chordEngine: Boolean(parsed.chordEngine),
      dualHandMod: Boolean(parsed.dualHandMod),
      looper: Boolean(parsed.looper),
      webMidi: false,
      videoRecorder: Boolean(parsed.videoRecorder),
    };
  } catch {
    return DEFAULT_BETA_FLAGS;
  }
}

function formatCameraError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Kamera izni reddedildi. İzin verebilir veya doğrudan fare/dokunmatik modunda deneyebilirsiniz.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'Kullanılabilir kamera bulunamadı. Fare ve dokunmatik modunda tüm modları hemen deneyebilirsiniz.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Kamera başka bir uygulama tarafından kullanılıyor. Fare/dokunmatik modunda devam edebilirsiniz.';
    }
  }
  if (err instanceof Error && err.message) {
    return `${err.message} — Fare/dokunmatik modunda devam edebilirsiniz.`;
  }
  return 'Kamera başlatılamadı. Fare/dokunmatik modunda devam edebilirsiniz.';
}

const MODE_ORDER: AppMode[] = ['draw', 'mandala', 'music', 'rhythm', 'particles'];

export default function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const trackerRef = useRef<HandTracker | null>(null);
  const kineticCanvasRef = useRef<KineticCanvas | null>(null);
  const rendererRef = useRef<Renderer>(new Renderer());
  const gestureDetectorRef = useRef<GestureDetector>(new GestureDetector());
  const stringInstrumentRef = useRef<StringInstrument>(new StringInstrument());
  const rhythmPadsRef = useRef<RhythmPads>(new RhythmPads());
  const particleFieldRef = useRef<ParticleField>(
    new ParticleField(PERFORMANCE_PROFILES.balanced.particleCount, 1280, 720),
  );
  const synthRef = useRef<SynthEngine>(new SynthEngine());
  const loopRef = useRef<LoopEngine>(new LoopEngine(6000));
  const midiRef = useRef<MidiEngine>(new MidiEngine());
  const recorderRef = useRef<PerformanceRecorder>(new PerformanceRecorder());

  const streamRef = useRef<MediaStream | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const sessionIdRef = useRef(0);

  const lastHandsRef = useRef<NormalizedLandmark[][]>([]);
  const lastGesturesRef = useRef<HandGestureState[]>([]);
  const activeHandIdsRef = useRef<Set<number>>(new Set());
  const prevFingerPosRef = useRef<Map<number, { pt: Point2D; timeMs: number }>>(
    new Map(),
  );
  const trailsRef = useRef<TrailPoint[]>([]);
  const pointerDownRef = useRef(false);
  const lastPointerRef = useRef<{ pt: Point2D; timeMs: number; vx: number; vy: number } | null>(null);
  const presetLoadedRef = useRef(false);
  const lastChimeBurstRef = useRef(0);

  const perfRef = useRef({
    frameCount: 0,
    fpsStartMs: performance.now(),
    lastFrameMs: performance.now(),
    smoothedLatencyMs: 0,
  });

  // UI state
  const [status, setStatus] = useState<CameraStatus>('loading');
  const [statusMessage, setStatusMessage] = useState(
    'Kamera ve hassas el takip motoru hazırlanıyor...',
  );
  const [inputSource, setInputSource] = useState<InputSource>('camera');
  const [delegateLabel, setDelegateLabel] = useState<string | null>(null);
  const [profile, setProfile] = useState<PerformanceProfile>('balanced');

  const [mode, setMode] = useState<AppMode>('draw');
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('dim');
  const [palette, setPalette] = useState<PalettePreset>(PALETTE_PRESETS[0]);
  const [brushSize, setBrushSize] = useState<number>(Config.DEFAULT_BRUSH_SIZE);
  const [symmetryOrder, setSymmetryOrder] = useState<number>(8);
  const [pointerTool, setPointerTool] = useState<PointerTool>('draw');
  const [instrument, setInstrument] = useState<InstrumentId>('harp');
  const [scale, setScale] = useState<ScaleId>('hijaz');
  const [drumLayout, setDrumLayout] = useState<DrumLayoutId>('classic');
  const [particleBehavior, setParticleBehavior] =
    useState<ParticleBehavior>('vortex');
  const [isMuted, setIsMuted] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState<boolean>(
    Config.SHOW_TELEMETRY,
  );
  const [showHelp, setShowHelp] = useState<boolean>(Config.SHOW_HELP);
  const [showBeta, setShowBeta] = useState(false);
  const [betaFlags, setBetaFlags] = useState<BetaFlags>(() => loadInitialBetaFlags());
  const [midiPorts, setMidiPorts] = useState<MidiPortInfo[]>([]);
  const [midiError, setMidiError] = useState<string | null>(null);
  const [selectedMidiId, setSelectedMidiId] = useState<string | null>(null);
  const [loopUi, setLoopUi] = useState({
    recording: false,
    playing: false,
    progress: 0,
    count: 0,
  });
  const [videoRecording, setVideoRecording] = useState(false);
  const [videoElapsedSec, setVideoElapsedSec] = useState(0);
  const [modCutoffHz, setModCutoffHz] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(Config.FULLSCREEN);
  const [toast, setToast] = useState<string | null>(null);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    fps: 0,
    latencyMs: 0,
    handsDetected: 0,
    activeGesture: 'idle',
    stringCount: 0,
    lastNote: null,
  });

  const modeRef = useRef(mode);
  const backdropRef = useRef(backdropMode);
  const paletteRef = useRef(palette);
  const brushSizeRef = useRef(brushSize);
  const symmetryRef = useRef(symmetryOrder);
  const pointerToolRef = useRef(pointerTool);
  const inputSourceRef = useRef(inputSource);
  const profileRef = useRef(profile);
  const betaFlagsRef = useRef<BetaFlags>(betaFlags);
  const lastBetaUiSyncRef = useRef(0);
  const modActiveRef = useRef(false);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    backdropRef.current = backdropMode;
  }, [backdropMode]);
  useEffect(() => {
    paletteRef.current = palette;
  }, [palette]);
  useEffect(() => {
    brushSizeRef.current = brushSize;
  }, [brushSize]);
  useEffect(() => {
    symmetryRef.current = symmetryOrder;
  }, [symmetryOrder]);
  useEffect(() => {
    pointerToolRef.current = pointerTool;
  }, [pointerTool]);
  useEffect(() => {
    inputSourceRef.current = inputSource;
  }, [inputSource]);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);
  useEffect(() => {
    betaFlagsRef.current = betaFlags;
    synthRef.current.setChordEngine(betaFlags.chordEngine);
    try {
      localStorage.setItem(
        BETA_STORAGE_KEY,
        JSON.stringify({ ...betaFlags, webMidi: false }),
      );
    } catch {
      // Yerel depolama kısıtlaması
    }
  }, [betaFlags]);

  useEffect(() => {
    const synth = synthRef.current;
    synth.setEventListeners({
      onNote: (freq, midi, velocity, panX) => {
        if (betaFlagsRef.current.looper) {
          loopRef.current.recordNote(freq, midi, velocity, panX, performance.now());
        }
        if (betaFlagsRef.current.webMidi) {
          midiRef.current.sendNote(midi, velocity);
        }
      },
      onDrum: (kind, velocity, panX) => {
        if (betaFlagsRef.current.looper) {
          loopRef.current.recordDrum(kind, velocity, panX, performance.now());
        }
        if (betaFlagsRef.current.webMidi) {
          midiRef.current.sendDrum(kind, velocity);
        }
      },
    });
    return () => {
      synth.setEventListeners({});
    };
  }, []);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2100);
  }, []);

  const ensureDisplaySize = useCallback(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { w: 1280, h: 720 };
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);

    if (canvas.width !== w || canvas.height !== h) {
      const oldW = canvas.width || w;
      const oldH = canvas.height || h;
      canvas.width = w;
      canvas.height = h;
      if (!kineticCanvasRef.current) {
        kineticCanvasRef.current = new KineticCanvas(w, h);
      } else {
        kineticCanvasRef.current.resize(w, h);
      }
      stringInstrumentRef.current.scaleStrings(oldW, oldH, w, h);
      particleFieldRef.current.resize(w, h);
    } else if (!kineticCanvasRef.current) {
      kineticCanvasRef.current = new KineticCanvas(w, h);
      particleFieldRef.current.resize(w, h);
    }
    return { w, h };
  }, []);

  const stopSession = useCallback(() => {
    sessionIdRef.current += 1;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    trackerRef.current?.close();
    trackerRef.current = null;
    lastHandsRef.current = [];
    lastGesturesRef.current = [];
    activeHandIdsRef.current.clear();
    prevFingerPosRef.current.clear();
    gestureDetectorRef.current.clearAll();
  }, []);

  const handleCycleProfile = useCallback(() => {
    setProfile((prev) => {
      const next: PerformanceProfile =
        prev === 'turbo' ? 'balanced' : prev === 'balanced' ? 'detail' : 'turbo';
      trackerRef.current?.setProfile(next);
      gestureDetectorRef.current.setProfile(next);
      const { w, h } = ensureDisplaySize();
      particleFieldRef.current.init(PERFORMANCE_PROFILES[next].particleCount, w, h);
      showToast(`Hız profili: ${PERFORMANCE_PROFILES[next].label}`);
      return next;
    });
  }, [ensureDisplaySize, showToast]);

  const handleExportPng = useCallback(() => {
    const kc = kineticCanvasRef.current;
    if (!kc) return;
    const filename = kc.exportPNG(true);
    showToast(`Kaydedildi: ${filename}`);
  }, [showToast]);

  const handleClear = useCallback(() => {
    if (modeRef.current === 'draw' || modeRef.current === 'mandala') {
      kineticCanvasRef.current?.clearAll();
      gestureDetectorRef.current.clearAll();
      showToast('Tuval temizlendi');
    } else if (modeRef.current === 'music') {
      stringInstrumentRef.current.clearAll();
      showToast('Teller temizlendi');
    } else if (modeRef.current === 'rhythm') {
      rhythmPadsRef.current.clearRipples();
      showToast('Efektler temizlendi');
    } else {
      const { w, h } = ensureDisplaySize();
      particleFieldRef.current.init(
        PERFORMANCE_PROFILES[profileRef.current].particleCount,
        w,
        h,
      );
      showToast('Parçacıklar sıfırlandı');
    }
  }, [ensureDisplaySize, showToast]);

  const handleLoadPreset = useCallback(
    (preset: StringPresetId) => {
      void synthRef.current.ensureUnlocked();
      const { w, h } = ensureDisplaySize();
      stringInstrumentRef.current.loadPreset(preset, synthRef.current, w, h);
      presetLoadedRef.current = true;
    },
    [ensureDisplaySize],
  );

  const handleModeChange = useCallback(
    (nextMode: AppMode) => {
      setMode(nextMode);
      kineticCanvasRef.current?.clearHand(99);
      trailsRef.current = [];
      if (nextMode === 'music') {
        setPointerTool('strum');
        void synthRef.current.ensureUnlocked();
        if (
          !presetLoadedRef.current &&
          stringInstrumentRef.current.getStrings().length === 0
        ) {
          const { w, h } = ensureDisplaySize();
          stringInstrumentRef.current.loadPreset('harp', synthRef.current, w, h);
          presetLoadedRef.current = true;
        }
        showToast('Müzik: Tek parmakla çal, pinch ile tel ger');
      } else if (nextMode === 'mandala') {
        setPointerTool('draw');
        kineticCanvasRef.current?.clearAll();
        showToast('Mandala: İki el simetrik geometri çiz');
      } else if (nextMode === 'rhythm') {
        void synthRef.current.ensureUnlocked();
        showToast('Ritim: Pedlere havada hız duyarlı vur');
      } else if (nextMode === 'particles') {
        void synthRef.current.ensureUnlocked();
        showToast('Parçacık: Pinch kara delik, hızlı savur patlat');
      } else {
        setPointerTool('draw');
        showToast('Çizim: Pinch çiz, açık avuç sil, yumruk PNG');
      }
    },
    [ensureDisplaySize, showToast],
  );

  const handleScaleChange = useCallback(
    (nextScale: ScaleId) => {
      setScale(nextScale);
      synthRef.current.setScale(nextScale);
      const { w, h } = ensureDisplaySize();
      stringInstrumentRef.current.reQuantizeAll(synthRef.current, w, h);
    },
    [ensureDisplaySize],
  );

  const handleInstrumentChange = useCallback((nextInst: InstrumentId) => {
    setInstrument(nextInst);
    synthRef.current.setInstrument(nextInst);
    void synthRef.current.ensureUnlocked();
  }, []);

  const handleDrumLayoutChange = useCallback((layout: DrumLayoutId) => {
    setDrumLayout(layout);
    rhythmPadsRef.current.setLayout(layout);
    void synthRef.current.ensureUnlocked();
  }, []);

  const handleParticleBehaviorChange = useCallback((b: ParticleBehavior) => {
    setParticleBehavior(b);
    particleFieldRef.current.setBehavior(b);
  }, []);

  const handleSupernova = useCallback(() => {
    void synthRef.current.ensureUnlocked();
    const { w, h } = ensureDisplaySize();
    particleFieldRef.current.burstSupernova(w * 0.5, h * 0.5, 760);
    synthRef.current.playFieldChime(1, 0.5);
  }, [ensureDisplaySize]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      synthRef.current.setMuted(next);
      return next;
    });
  }, []);

  const handleCycleBackdrop = useCallback(() => {
    setBackdropMode((prev) =>
      prev === 'camera' ? 'dim' : prev === 'dim' ? 'void' : 'camera',
    );
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Tarayıcı tam ekran kısıtlaması
    }
  }, []);

  const handleReconnectMidi = useCallback(async () => {
    const res = await midiRef.current.connect();
    if (!res.ok) {
      setMidiPorts([]);
      setSelectedMidiId(null);
      setMidiError(res.error ?? 'MIDI bağlantısı kurulamadı.');
      return;
    }
    setMidiError(null);
    setMidiPorts(res.ports);
    setSelectedMidiId((prev) =>
      prev && res.ports.some((p) => p.id === prev) ? prev : (res.ports[0]?.id ?? null),
    );
    showToast(
      res.ports.length > 0
        ? `MIDI hazır: ${res.ports.length} port bulundu`
        : 'MIDI erişimi açıldı (port bekleniyor)',
    );
  }, [showToast]);

  const handleSelectMidi = useCallback((id: string) => {
    midiRef.current.selectOutput(id);
    setSelectedMidiId(id);
  }, []);

  const handleToggleBeta = useCallback(
    (key: keyof BetaFlags) => {
      const nextVal = !betaFlagsRef.current[key];
      setBetaFlags((prev) => ({ ...prev, [key]: nextVal }));

      if (key === 'chordEngine') {
        synthRef.current.setChordEngine(nextVal);
        showToast(nextVal ? 'Beta: Akor Motoru açıldı' : 'Akor Motoru kapatıldı');
      } else if (key === 'dualHandMod') {
        if (!nextVal) {
          synthRef.current.resetModulation();
          modActiveRef.current = false;
          setModCutoffHz(null);
        }
        showToast(
          nextVal
            ? 'Beta: Çift El Modülasyon açıldı'
            : 'Çift El Modülasyon kapatıldı',
        );
      } else if (key === 'looper') {
        if (!nextVal) {
          loopRef.current.clear();
          setLoopUi({ recording: false, playing: false, progress: 0, count: 0 });
        }
        showToast(nextVal ? 'Beta: Canlı Looper açıldı' : 'Canlı Looper kapatıldı');
      } else if (key === 'webMidi') {
        if (nextVal) {
          void handleReconnectMidi();
        } else {
          midiRef.current.disconnect();
          setMidiPorts([]);
          setMidiError(null);
          setSelectedMidiId(null);
          showToast('Web MIDI kapatıldı');
        }
      } else if (key === 'videoRecorder') {
        if (!nextVal && recorderRef.current.isRecording()) {
          recorderRef.current.stop();
          setVideoRecording(false);
          setVideoElapsedSec(0);
        }
        showToast(
          nextVal ? 'Beta: Video Kaydedici açıldı' : 'Video Kaydedici kapatıldı',
        );
      }
    },
    [handleReconnectMidi, showToast],
  );

  const handleToggleLoopRecord = useCallback(() => {
    void synthRef.current.ensureUnlocked();
    loopRef.current.toggleRecord(performance.now());
    const st = loopRef.current.getState();
    setLoopUi((prev) => ({
      ...prev,
      recording: st.isRecording,
      playing: st.isPlaying,
      count: st.eventCount,
    }));
  }, []);

  const handleToggleLoopPlay = useCallback(() => {
    void synthRef.current.ensureUnlocked();
    loopRef.current.togglePlay(performance.now());
    const st = loopRef.current.getState();
    setLoopUi((prev) => ({
      ...prev,
      recording: st.isRecording,
      playing: st.isPlaying,
      count: st.eventCount,
      progress: st.isPlaying ? prev.progress : 0,
    }));
  }, []);

  const handleClearLoop = useCallback(() => {
    loopRef.current.clear();
    setLoopUi({ recording: false, playing: false, progress: 0, count: 0 });
    showToast('Loop temizlendi');
  }, [showToast]);

  const handleToggleVideoRecord = useCallback(async () => {
    if (recorderRef.current.isRecording()) {
      recorderRef.current.stop();
      setVideoRecording(false);
      setVideoElapsedSec(0);
      showToast('Video indiriliyor (.webm)');
      return;
    }
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    await synthRef.current.ensureUnlocked();
    const ok = recorderRef.current.start(canvas, synthRef.current.getAudioStream());
    if (ok) {
      setVideoRecording(true);
      setVideoElapsedSec(0);
      showToast('60 FPS video kaydı başladı');
    } else {
      showToast('Tarayıcı WebM video kaydını desteklemiyor');
    }
  }, [showToast]);

  const startRenderLoop = useCallback(
    (activeSessionId: number) => {
      perfRef.current = {
        frameCount: 0,
        fpsStartMs: performance.now(),
        lastFrameMs: performance.now(),
        smoothedLatencyMs: 0,
      };

      const attractors: FieldAttractor[] = [];

      const loop = (now: number) => {
        if (sessionIdRef.current !== activeSessionId) return;

        const frameStartMs = performance.now();
        const dtSec = (now - perfRef.current.lastFrameMs) / 1000;
        perfRef.current.lastFrameMs = now;

        const displayCanvas = displayCanvasRef.current;
        if (!displayCanvas) return;
        const { w, h } = ensureDisplaySize();
        const kc = kineticCanvasRef.current;
        if (!kc) return;

        // En düşük gecikme için alpha:false + desynchronized context
        const ctx = displayCanvas.getContext('2d', {
          alpha: false,
          desynchronized: true,
        });
        const tracker = trackerRef.current;
        const video = videoRef.current;
        const synth = synthRef.current;
        const stringsEngine = stringInstrumentRef.current;
        const padsEngine = rhythmPadsRef.current;
        const fieldEngine = particleFieldRef.current;
        const currentMode = modeRef.current;
        const currentPalette = paletteRef.current;

        let measuredLatency = 0;

        // Kamera görüntüsü ve el noktalarının birebir örtüşmesi için ortak cover dikdörtgeni
        const videoRect =
          inputSourceRef.current === 'camera' && video && video.videoWidth > 0
            ? computeVideoRect(video.videoWidth, video.videoHeight, w, h)
            : { x: 0, y: 0, w, h };

        // 1. Kamera modunda yüksek hızlı ve hizalı el takibi
        if (
          inputSourceRef.current === 'camera' &&
          tracker &&
          video &&
          video.readyState >= 2
        ) {
          const result = tracker.process(video, now);
          if (result !== null) {
            measuredLatency = result.inferenceMs;
            lastHandsRef.current = result.hands;
            const detector = gestureDetectorRef.current;
            const gestures: HandGestureState[] = [];
            const seenIds = new Set<number>();

            for (let handId = 0; handId < result.hands.length; handId++) {
              seenIds.add(handId);
              const g = detector.processHand(
                handId,
                result.hands[handId],
                now,
                currentMode === 'draw' || currentMode === 'mandala',
              );
              if (!g) continue;
              gestures.push(g);

              const ix = videoRect.x + g.indexPos.x * videoRect.w;
              const iy = videoRect.y + g.indexPos.y * videoRect.h;
              const px = videoRect.x + g.palmCenter.x * videoRect.w;
              const py = videoRect.y + g.palmCenter.y * videoRect.h;
              const pinchX = videoRect.x + g.pinchCenter.x * videoRect.w;
              const pinchY = videoRect.y + g.pinchCenter.y * videoRect.h;
              const speedPxPerSec = Math.hypot(
                g.indexVel.x * videoRect.w,
                g.indexVel.y * videoRect.h,
              );
              const handColor =
                handId === 0 ? currentPalette.primary : currentPalette.secondary;

              if (currentMode === 'draw' || currentMode === 'mandala') {
                if (stringsEngine.isManipulating(handId)) {
                  stringsEngine.endPinch(handId, w, h, synth);
                }

                if (g.gesture === 'pinch') {
                  if (currentMode === 'mandala') {
                    kc.drawMandalaLine(
                      handId,
                      ix,
                      iy,
                      g.depth,
                      handColor,
                      brushSizeRef.current,
                      symmetryRef.current,
                    );
                  } else {
                    kc.drawLine(handId, ix, iy, g.depth, handColor, brushSizeRef.current);
                  }
                } else {
                  kc.clearHand(handId);
                }

                if (g.gesture === 'erase') {
                  kc.eraseAt(px, py, Config.DEFAULT_ERASER_RADIUS);
                }

                if (g.gesture === 'resize') {
                  // Ölçekten bağımsız parmak aralığı (0.18 kapalı -> 0.85 açık)
                  const mapped = Math.round(
                    Math.max(
                      Config.LINE_THICKNESS_MIN,
                      Math.min(
                        Config.LINE_THICKNESS_MAX,
                        ((g.spreadDistance - 0.16) / 0.65) * 34 + 3,
                      ),
                    ),
                  );
                  if (Math.abs(mapped - brushSizeRef.current) >= 1) {
                    brushSizeRef.current = mapped;
                    setBrushSize(mapped);
                  }
                }

                if (g.exportTriggered) {
                  const filename = kc.exportPNG(true);
                  showToast(`Yumruk jesti: ${filename}`);
                }
              } else if (currentMode === 'music') {
                kc.clearHand(handId);

                if (g.gesture === 'pinch') {
                  if (!stringsEngine.isManipulating(handId)) {
                    stringsEngine.startPinch(
                      handId,
                      { x: pinchX, y: pinchY },
                      w,
                      h,
                      synth,
                    );
                  } else {
                    stringsEngine.updatePinch(
                      handId,
                      { x: pinchX, y: pinchY },
                      w,
                      h,
                      synth,
                    );
                  }
                } else if (stringsEngine.isManipulating(handId)) {
                  stringsEngine.endPinch(handId, w, h, synth);
                }

                if (g.gesture === 'erase') {
                  stringsEngine.eraseAt({ x: px, y: py });
                }

                if (g.gesture === 'point' || g.gesture === 'idle') {
                  const prev = prevFingerPosRef.current.get(handId);
                  if (prev) {
                    stringsEngine.checkPluck(
                      prev.pt,
                      { x: ix, y: iy },
                      speedPxPerSec,
                      w,
                      synth,
                      now,
                    );
                    if (speedPxPerSec > 180) {
                      trailsRef.current.push({ x: ix, y: iy, alpha: 0.9, color: handColor });
                    }
                  }
                  prevFingerPosRef.current.set(handId, { pt: { x: ix, y: iy }, timeMs: now });
                } else {
                  prevFingerPosRef.current.delete(handId);
                }
              } else if (currentMode === 'rhythm') {
                kc.clearHand(handId);
                padsEngine.checkHit(handId, ix, iy, speedPxPerSec, w, h, synth, now);
                if (speedPxPerSec > 200) {
                  trailsRef.current.push({ x: ix, y: iy, alpha: 0.85, color: handColor });
                }
              } else if (currentMode === 'particles') {
                kc.clearHand(handId);
                if (speedPxPerSec > 1650 && now - lastChimeBurstRef.current > 240) {
                  lastChimeBurstRef.current = now;
                  fieldEngine.burstSupernova(ix, iy, 680);
                  synth.playFieldChime(0.9, ix / w);
                }
              }
            }

            for (const prevId of activeHandIdsRef.current) {
              if (!seenIds.has(prevId)) {
                kc.clearHand(prevId);
                detector.clearHand(prevId);
                padsEngine.releaseHand(prevId);
                prevFingerPosRef.current.delete(prevId);
                if (stringsEngine.isManipulating(prevId)) {
                  stringsEngine.endPinch(prevId, w, h, synth);
                }
              }
            }
            activeHandIdsRef.current = seenIds;
            lastGesturesRef.current = gestures;
          }
        }

        // 2. Fizik güncellemeleri
        if (currentMode === 'music') {
          stringsEngine.update(dtSec);
        } else if (currentMode === 'rhythm') {
          padsEngine.update(dtSec);
        } else if (currentMode === 'particles') {
          attractors.length = 0;
          if (inputSourceRef.current === 'camera') {
            for (let i = 0; i < lastGesturesRef.current.length; i++) {
              const g = lastGesturesRef.current[i];
              attractors.push({
                x: videoRect.x + g.palmCenter.x * videoRect.w,
                y: videoRect.y + g.palmCenter.y * videoRect.h,
                vx: g.indexVel.x * videoRect.w * 0.4,
                vy: g.indexVel.y * videoRect.h * 0.4,
                strength: g.gesture === 'pinch' ? 1.55 : 1.0,
                isSingularity: g.gesture === 'pinch',
              });
            }
          } else if (lastPointerRef.current) {
            attractors.push({
              x: lastPointerRef.current.pt.x,
              y: lastPointerRef.current.pt.y,
              vx: lastPointerRef.current.vx * 0.5,
              vy: lastPointerRef.current.vy * 0.5,
              strength: pointerDownRef.current ? 1.65 : 0.95,
              isSingularity: pointerDownRef.current,
            });
          }
          fieldEngine.update(dtSec, attractors, now * 0.001);
        }

        const trails = trailsRef.current;
        for (let i = trails.length - 1; i >= 0; i--) {
          trails[i].alpha -= dtSec * 4.2;
          if (trails[i].alpha <= 0) trails.splice(i, 1);
        }

        // 2b. Beta motorları: Canlı Looper + Çift El Modülasyon
        let loopProgressNow = 0;
        if (betaFlagsRef.current.looper) {
          loopProgressNow = loopRef.current.tick(now, (ev) => {
            if (ev.type === 'note' && ev.freq !== undefined) {
              synth.playPluck(ev.freq, ev.velocity, ev.panX, true);
              if (betaFlagsRef.current.webMidi && ev.midi !== undefined) {
                midiRef.current.sendNote(ev.midi, ev.velocity);
              }
            } else if (ev.type === 'drum' && ev.kind) {
              synth.playDrum(ev.kind, ev.velocity, ev.panX, true);
              if (betaFlagsRef.current.webMidi) {
                midiRef.current.sendDrum(ev.kind, ev.velocity);
              }
            }
          });
        }

        let nextCutoff: number | null = null;
        if (betaFlagsRef.current.dualHandMod && lastGesturesRef.current.length >= 2) {
          const modHand = lastGesturesRef.current[1];
          const norm = Math.max(0, Math.min(1, 1 - modHand.palmCenter.y));
          nextCutoff = synth.setModulation(norm);
          modActiveRef.current = true;
          if (betaFlagsRef.current.webMidi) {
            midiRef.current.sendFilterCC(norm);
          }
        } else if (modActiveRef.current) {
          synth.resetModulation();
          modActiveRef.current = false;
        }

        if (now - lastBetaUiSyncRef.current >= 80) {
          lastBetaUiSyncRef.current = now;
          if (betaFlagsRef.current.looper) {
            const st = loopRef.current.getState();
            setLoopUi((prev) =>
              prev.recording === st.isRecording &&
              prev.playing === st.isPlaying &&
              prev.count === st.eventCount &&
              Math.abs(prev.progress - loopProgressNow) < 0.008
                ? prev
                : {
                    recording: st.isRecording,
                    playing: st.isPlaying,
                    progress: loopProgressNow,
                    count: st.eventCount,
                  },
            );
          }
          if (recorderRef.current.isRecording()) {
            setVideoElapsedSec(recorderRef.current.getElapsedSec());
          }
          if (nextCutoff !== null) {
            setModCutoffHz(nextCutoff);
          } else {
            setModCutoffHz((prev) => (prev === null ? prev : null));
          }
        }

        // 3. Sahneyi çiz
        if (ctx) {
          rendererRef.current.render({
            ctx,
            video: inputSourceRef.current === 'camera' ? video : null,
            videoRect,
            drawingCanvas: kc.getCanvas(),
            hands: lastHandsRef.current,
            gestures: lastGesturesRef.current,
            strings: stringsEngine.getStrings(),
            draftStrings: stringsEngine.getDraftStrings(),
            drumPads: padsEngine.getPads(),
            drumRipples: padsEngine.getRipples(),
            drumPulse: padsEngine.getPulseIntensity(),
            fieldParticles: fieldEngine.getParticles(),
            particles: stringsEngine.getParticles(),
            ripples: stringsEngine.getRipples(),
            trails,
            spectrum: synth.getFrequencyData(),
            width: w,
            height: h,
            mode: currentMode,
            symmetryOrder: symmetryRef.current,
            backdropMode:
              inputSourceRef.current === 'pointer' && backdropRef.current === 'camera'
                ? 'void'
                : backdropRef.current,
            brushSize: brushSizeRef.current,
            eraserRadius: Config.DEFAULT_ERASER_RADIUS,
            activeColor: currentPalette.primary,
            secondaryColor: currentPalette.secondary,
          });
        }

        const totalFrameMs =
          measuredLatency > 0 ? measuredLatency : performance.now() - frameStartMs;
        perfRef.current.smoothedLatencyMs =
          perfRef.current.smoothedLatencyMs === 0
            ? totalFrameMs
            : perfRef.current.smoothedLatencyMs * 0.85 + totalFrameMs * 0.15;

        perfRef.current.frameCount += 1;
        const elapsed = (now - perfRef.current.fpsStartMs) / 1000;
        if (elapsed >= 0.35) {
          const fps = perfRef.current.frameCount / elapsed;
          perfRef.current.frameCount = 0;
          perfRef.current.fpsStartMs = now;
          const primaryGesture = lastGesturesRef.current[0]?.gesture ?? 'idle';
          setTelemetry({
            fps,
            latencyMs: perfRef.current.smoothedLatencyMs,
            handsDetected: lastHandsRef.current.length,
            activeGesture: primaryGesture,
            stringCount: stringsEngine.getStrings().length,
            lastNote:
              currentMode === 'rhythm'
                ? padsEngine.getLastHitLabel()
                : stringsEngine.getLastNote(),
          });
        }

        rafIdRef.current = requestAnimationFrame(loop);
      };

      rafIdRef.current = requestAnimationFrame(loop);
    },
    [ensureDisplaySize, showToast],
  );

  const startPointerMode = useCallback(() => {
    stopSession();
    const sessionId = sessionIdRef.current;
    setInputSource('pointer');
    setBackdropMode('void');
    setDelegateLabel(null);
    setStatus('pointer');
    ensureDisplaySize();
    startRenderLoop(sessionId);
  }, [ensureDisplaySize, startRenderLoop, stopSession]);

  const startCameraSession = useCallback(async () => {
    stopSession();
    const sessionId = sessionIdRef.current;
    setInputSource('camera');
    setStatus('loading');
    setStatusMessage('Kamera ve düşük gecikmeli el takip motoru hazırlanıyor...');

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setStatusMessage(
        'Tarayıcı kamera API desteği bulunamadı. Fare ve dokunmatik modunda devam edebilirsiniz.',
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: Config.CAMERA_WIDTH },
            height: { ideal: Config.CAMERA_HEIGHT },
            frameRate: { ideal: Config.CAMERA_FPS },
            facingMode: 'user',
          },
          audio: false,
        });
      } catch (constraintErr) {
        if (
          constraintErr instanceof DOMException &&
          constraintErr.name === 'OverconstrainedError'
        ) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw constraintErr;
        }
      }

      if (sessionIdRef.current !== sessionId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopSession();
        return;
      }
      video.srcObject = stream;
      await video.play();

      if (sessionIdRef.current !== sessionId) return;

      ensureDisplaySize();
      gestureDetectorRef.current.setProfile(profileRef.current);

      const tracker = new HandTracker();
      const delegate = await tracker.init({
        wasmUrl: Config.MEDIAPIPE_WASM_URL,
        modelUrl: Config.MODEL_URL,
        maxHands: Config.MAX_HANDS,
        minDetectionConfidence: Config.MIN_HAND_DETECTION_CONFIDENCE,
        minPresenceConfidence: Config.MIN_HAND_PRESENCE_CONFIDENCE,
        minTrackingConfidence: Config.MIN_TRACKING_CONFIDENCE,
        profile: profileRef.current,
      });

      if (sessionIdRef.current !== sessionId) {
        tracker.close();
        return;
      }

      trackerRef.current = tracker;
      setDelegateLabel(delegate);
      setBackdropMode('dim');
      setStatus('running');
      startRenderLoop(sessionId);
    } catch (err) {
      if (sessionIdRef.current !== sessionId) return;
      stopSession();
      setStatus('error');
      setStatusMessage(formatCameraError(err));
    }
  }, [ensureDisplaySize, startRenderLoop, stopSession]);

  // Fare / Dokunmatik etkileşimi (5 modun tamamı)
  const getCanvasPoint = (e: ReactPointerEvent<HTMLCanvasElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * e.currentTarget.height,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    void synthRef.current.ensureUnlocked();
    if (status !== 'pointer' && status !== 'running') return;
    pointerDownRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);

    const pt = getCanvasPoint(e);
    const now = performance.now();
    lastPointerRef.current = { pt, timeMs: now, vx: 0, vy: 0 };
    const { w, h } = ensureDisplaySize();

    if (mode === 'draw' || mode === 'mandala') {
      if (pointerTool === 'erase') {
        kineticCanvasRef.current?.eraseAt(pt.x, pt.y, Config.DEFAULT_ERASER_RADIUS);
      } else if (mode === 'mandala') {
        kineticCanvasRef.current?.drawMandalaLine(
          99,
          pt.x,
          pt.y,
          -0.06,
          palette.primary,
          brushSize,
          symmetryOrder,
        );
      } else {
        kineticCanvasRef.current?.drawLine(99, pt.x, pt.y, -0.06, palette.primary, brushSize);
      }
    } else if (mode === 'music' && (pointerTool === 'edit' || e.shiftKey)) {
      stringInstrumentRef.current.startPinch(99, pt, w, h, synthRef.current);
    } else if (mode === 'rhythm') {
      rhythmPadsRef.current.checkHit(99, pt.x, pt.y, 920, w, h, synthRef.current, now);
    } else if (mode === 'particles') {
      particleFieldRef.current.burstSupernova(pt.x, pt.y, 520);
      synthRef.current.playFieldChime(0.8, pt.x / w);
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (status !== 'pointer' && status !== 'running') return;
    const pt = getCanvasPoint(e);
    const now = performance.now();
    const prev = lastPointerRef.current;
    const dtSec = prev ? Math.max(0.004, (now - prev.timeMs) / 1000) : 0.016;
    const vx = prev ? (pt.x - prev.pt.x) / dtSec : 0;
    const vy = prev ? (pt.y - prev.pt.y) / dtSec : 0;
    const speedPxPerSec = Math.hypot(vx, vy);
    const { w, h } = ensureDisplaySize();

    if ((mode === 'draw' || mode === 'mandala') && pointerDownRef.current) {
      if (pointerTool === 'erase') {
        kineticCanvasRef.current?.eraseAt(pt.x, pt.y, Config.DEFAULT_ERASER_RADIUS);
      } else if (mode === 'mandala') {
        kineticCanvasRef.current?.drawMandalaLine(
          99,
          pt.x,
          pt.y,
          -0.06,
          palette.primary,
          brushSize,
          symmetryOrder,
        );
      } else {
        kineticCanvasRef.current?.drawLine(99, pt.x, pt.y, -0.06, palette.primary, brushSize);
      }
    } else if (mode === 'music') {
      if (stringInstrumentRef.current.isManipulating(99)) {
        stringInstrumentRef.current.updatePinch(99, pt, w, h, synthRef.current);
      } else if (prev && (pointerDownRef.current || status === 'pointer')) {
        stringInstrumentRef.current.checkPluck(
          prev.pt,
          pt,
          speedPxPerSec,
          w,
          synthRef.current,
          now,
        );
        if (speedPxPerSec > 180) {
          trailsRef.current.push({ x: pt.x, y: pt.y, alpha: 0.85, color: palette.primary });
        }
      }
    } else if (mode === 'rhythm' && (pointerDownRef.current || status === 'pointer')) {
      rhythmPadsRef.current.checkHit(99, pt.x, pt.y, speedPxPerSec, w, h, synthRef.current, now);
    }

    lastPointerRef.current = { pt, timeMs: now, vx, vy };
  };

  const handlePointerUp = () => {
    pointerDownRef.current = false;
    kineticCanvasRef.current?.clearHand(99);
    rhythmPadsRef.current.releaseHand(99);
    if (stringInstrumentRef.current.isManipulating(99)) {
      const { w, h } = ensureDisplaySize();
      stringInstrumentRef.current.endPinch(99, w, h, synthRef.current);
    }
  };

  useEffect(() => {
    void startCameraSession();
    return () => {
      stopSession();
      recorderRef.current.stop();
      midiRef.current.disconnect();
      synthRef.current.close();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, [startCameraSession, stopSession]);

  useEffect(() => {
    const onResize = () => ensureDisplaySize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [ensureDisplaySize]);

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT')) return;

      const key = event.key.toLowerCase();
      const idx = Number(key) - 1;
      if (idx >= 0 && idx < MODE_ORDER.length) {
        handleModeChange(MODE_ORDER[idx]);
      } else if (key === 'm') {
        handleModeChange(modeRef.current === 'draw' ? 'music' : 'draw');
      } else if (key === 'p') {
        handleCycleProfile();
      } else if (key === 'c') {
        handleClear();
      } else if (key === 's') {
        handleExportPng();
      } else if (key === 'e') {
        setPointerTool((prev) => (prev === 'erase' ? 'draw' : 'erase'));
      } else if (key === 'b') {
        handleCycleBackdrop();
      } else if (key === 'f') {
        void handleToggleFullscreen();
      } else if (key === 'i') {
        setShowHelp((prev) => {
          const next = !prev;
          if (next) setShowBeta(false);
          return next;
        });
      } else if (key === 'h') {
        setShowTelemetry((prev) => !prev);
      } else if (key === 'q') {
        stopSession();
        setStatus('stopped');
        setStatusMessage('Sistem durduruldu.');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleClear,
    handleCycleBackdrop,
    handleCycleProfile,
    handleExportPng,
    handleModeChange,
    handleToggleFullscreen,
    stopSession,
  ]);

  const showLiveUi = status === 'running' || status === 'pointer';
  const betaActiveCount = Object.values(betaFlags).filter(Boolean).length;

  return (
    <main className="app-root">
      <video ref={videoRef} className="hidden-video" playsInline muted autoPlay />
      <canvas
        ref={displayCanvasRef}
        className="display-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

      {showLiveUi && (
        <>
          <Hud
            mode={mode}
            onModeChange={handleModeChange}
            inputSource={inputSource}
            telemetry={telemetry}
            showTelemetry={showTelemetry}
            showHelp={showHelp}
            onToggleHelp={() =>
              setShowHelp((prev) => {
                const next = !prev;
                if (next) setShowBeta(false);
                return next;
              })
            }
            showBeta={showBeta}
            betaActiveCount={betaActiveCount}
            onToggleBeta={() =>
              setShowBeta((prev) => {
                const next = !prev;
                if (next) setShowHelp(false);
                return next;
              })
            }
            backdropMode={backdropMode}
            onCycleBackdrop={handleCycleBackdrop}
            profile={profile}
            onCycleProfile={handleCycleProfile}
            isMuted={isMuted}
            onToggleMute={handleToggleMute}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => void handleToggleFullscreen()}
            palette={palette}
            onPaletteChange={setPalette}
            brushSize={brushSize}
            onBrushSizeChange={setBrushSize}
            symmetryOrder={symmetryOrder}
            onSymmetryChange={setSymmetryOrder}
            pointerTool={pointerTool}
            onPointerToolChange={setPointerTool}
            onClear={handleClear}
            onExportPng={handleExportPng}
            instrument={instrument}
            onInstrumentChange={handleInstrumentChange}
            scale={scale}
            onScaleChange={handleScaleChange}
            onLoadPreset={handleLoadPreset}
            drumLayout={drumLayout}
            onDrumLayoutChange={handleDrumLayoutChange}
            particleBehavior={particleBehavior}
            onParticleBehaviorChange={handleParticleBehaviorChange}
            onSupernova={handleSupernova}
            onRetryCamera={() => void startCameraSession()}
            delegateLabel={delegateLabel}
          />

          <BetaPanel
            open={showBeta}
            onClose={() => setShowBeta(false)}
            flags={betaFlags}
            onToggle={handleToggleBeta}
            midiPorts={midiPorts}
            midiError={midiError}
            selectedMidiId={selectedMidiId}
            onSelectMidi={handleSelectMidi}
            onReconnectMidi={() => void handleReconnectMidi()}
          />

          <BetaStrip
            showLooper={betaFlags.looper}
            loopRecording={loopUi.recording}
            loopPlaying={loopUi.playing}
            loopProgress={loopUi.progress}
            loopEventCount={loopUi.count}
            onToggleLoopRecord={handleToggleLoopRecord}
            onToggleLoopPlay={handleToggleLoopPlay}
            onClearLoop={handleClearLoop}
            showRecorder={betaFlags.videoRecorder}
            isVideoRecording={videoRecording}
            videoElapsedSec={videoElapsedSec}
            onToggleVideoRecord={() => void handleToggleVideoRecord()}
            modCutoffHz={betaFlags.dualHandMod ? modCutoffHz : null}
          />
        </>
      )}

      {toast && (
        <div className="hud-toast" role="status">
          {toast}
        </div>
      )}

      {!showLiveUi && (
        <div className="status-overlay" role="status">
          <h1 className="status-title">Kinetik El Takip Sistemi</h1>
          <p className="status-message">{statusMessage}</p>
          {(status === 'error' || status === 'stopped') && (
            <div className="status-actions">
              <button
                type="button"
                className="action-button"
                onClick={() => void startCameraSession()}
              >
                {status === 'stopped' ? 'Kamerayı Başlat' : 'Tekrar Dene'}
              </button>
              <button
                type="button"
                className="action-button action-button-secondary"
                onClick={startPointerMode}
              >
                Fare / Dokunmatik ile Devam Et
              </button>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
