import { Circle, Play, Square, Trash2, Video, X } from 'lucide-react';
import type { MidiPortInfo } from '../audio/midiEngine';
import type { BetaFlags } from '../types';

interface BetaPanelProps {
  open: boolean;
  onClose: () => void;
  flags: BetaFlags;
  onToggle: (key: keyof BetaFlags) => void;
  midiPorts: MidiPortInfo[];
  midiError: string | null;
  selectedMidiId: string | null;
  onSelectMidi: (id: string) => void;
  onReconnectMidi: () => void;
}

interface BetaItemDef {
  key: keyof BetaFlags;
  title: string;
  desc: string;
}

const BETA_ITEMS: BetaItemDef[] = [
  {
    key: 'chordEngine',
    title: 'Akor Motoru',
    desc: 'Tek tele vuruşta gama uygun çok sesli sinematik armoni ekler.',
  },
  {
    key: 'dualHandMod',
    title: 'Çift El Modülasyon',
    desc: 'İkinci elin yüksekliği canlı filtre kesimini ve yankıyı yönetir.',
  },
  {
    key: 'looper',
    title: 'Canlı Looper',
    desc: 'Teller ve hava davulu vuruşlarını 6 sn döngüde üst üste kaydeder.',
  },
  {
    key: 'webMidi',
    title: 'Web MIDI Çıkışı',
    desc: 'El hareketlerini Ableton, FL Studio veya donanım synthlere yollar.',
  },
  {
    key: 'videoRecorder',
    title: 'Video Kaydedici',
    desc: '60 FPS sahneyi canlı ses ile birlikte WebM videosu olarak indirir.',
  },
];

export function BetaPanel({
  open,
  onClose,
  flags,
  onToggle,
  midiPorts,
  midiError,
  selectedMidiId,
  onSelectMidi,
  onReconnectMidi,
}: BetaPanelProps) {
  if (!open) return null;

  return (
    <aside className="beta-sheet" aria-label="Beta Laboratuvarı">
      <div className="help-head">
        <div>
          <h2 className="help-title">Beta Laboratuvarı</h2>
          <p className="beta-sub">Deneysel özellikleri tek tıkla açıp kapatın</p>
        </div>
        <button
          type="button"
          className="hud-icon-btn"
          onClick={onClose}
          aria-label="Kapat"
        >
          <X size={16} />
        </button>
      </div>

      <div className="beta-list">
        {BETA_ITEMS.map((item) => {
          const active = flags[item.key];
          return (
            <div key={item.key} className="beta-item">
              <div className="beta-copy">
                <span className="beta-name">{item.title}</span>
                <span className="beta-desc">{item.desc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={active}
                aria-label={item.title}
                className={`beta-switch ${active ? 'is-on' : ''}`}
                onClick={() => onToggle(item.key)}
              >
                <span className="beta-knob" />
              </button>
            </div>
          );
        })}
      </div>

      {flags.webMidi && (
        <div className="beta-midi-box">
          <div className="beta-midi-row">
            <span className="help-label" style={{ margin: 0 }}>
              MIDI Çıkış Portu
            </span>
            <button
              type="button"
              className="beta-mini-link"
              onClick={onReconnectMidi}
            >
              Tara
            </button>
          </div>
          {midiError ? (
            <p className="beta-midi-note">{midiError}</p>
          ) : midiPorts.length === 0 ? (
            <p className="beta-midi-note">
              Bağlı MIDI portu bulunamadı. Sanal MIDI portu (IAC / loopMIDI) açıp
              Tara butonuna basın.
            </p>
          ) : (
            <select
              className="dock-select"
              style={{ width: '100%' }}
              value={selectedMidiId ?? ''}
              onChange={(e) => onSelectMidi(e.target.value)}
            >
              {midiPorts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </aside>
  );
}

interface BetaStripProps {
  showLooper: boolean;
  loopRecording: boolean;
  loopPlaying: boolean;
  loopProgress: number;
  loopEventCount: number;
  onToggleLoopRecord: () => void;
  onToggleLoopPlay: () => void;
  onClearLoop: () => void;
  showRecorder: boolean;
  isVideoRecording: boolean;
  videoElapsedSec: number;
  onToggleVideoRecord: () => void;
  modCutoffHz: number | null;
}

export function BetaStrip({
  showLooper,
  loopRecording,
  loopPlaying,
  loopProgress,
  loopEventCount,
  onToggleLoopRecord,
  onToggleLoopPlay,
  onClearLoop,
  showRecorder,
  isVideoRecording,
  videoElapsedSec,
  onToggleVideoRecord,
  modCutoffHz,
}: BetaStripProps) {
  if (!showLooper && !showRecorder && modCutoffHz === null) return null;

  return (
    <>
      {(showLooper || showRecorder) && (
        <div className="beta-strip" aria-label="Aktif beta araçları">
          {showLooper && (
            <div className="strip-group">
              <button
                type="button"
                className={`strip-btn ${loopRecording ? 'is-rec' : ''}`}
                onClick={onToggleLoopRecord}
                title="Döngü kaydı (overdub)"
              >
                <Circle size={11} fill={loopRecording ? 'currentColor' : 'none'} />
                <span>{loopRecording ? 'Kayıt' : 'Loop'}</span>
              </button>
              <button
                type="button"
                className="strip-btn"
                onClick={onToggleLoopPlay}
                title={loopPlaying ? 'Durdur' : 'Oynat'}
              >
                {loopPlaying ? <Square size={11} /> : <Play size={11} />}
              </button>
              <div className="loop-bar" aria-hidden="true">
                <div
                  className="loop-fill"
                  style={{ transform: `scaleX(${loopProgress})` }}
                />
              </div>
              <span className="strip-count">{loopEventCount}</span>
              <button
                type="button"
                className="strip-btn"
                onClick={onClearLoop}
                title="Loop temizle"
              >
                <Trash2 size={12} />
              </button>
            </div>
          )}

          {showLooper && showRecorder && (
            <span className="dock-divider" aria-hidden="true" />
          )}

          {showRecorder && (
            <div className="strip-group">
              <button
                type="button"
                className={`strip-btn ${isVideoRecording ? 'is-rec' : ''}`}
                onClick={onToggleVideoRecord}
              >
                <Video size={13} />
                <span>
                  {isVideoRecording
                    ? `Durdur ${videoElapsedSec.toFixed(1)}s`
                    : 'WebM Kaydet'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {modCutoffHz !== null && (
        <div className="mod-readout" aria-live="off">
          <span className="mod-label">LPF</span>
          <span className="mod-val">
            {modCutoffHz >= 1000
              ? `${(modCutoffHz / 1000).toFixed(1)} kHz`
              : `${Math.round(modCutoffHz)} Hz`}
          </span>
        </div>
      )}
    </>
  );
}
