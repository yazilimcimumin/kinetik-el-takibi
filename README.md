# Kinetik Hand Tracking & Spatial Instrument

A real-time, low-latency hand-tracking system for **depth-sensitive kinetic air drawing** and **gesture-sculpted spatial music synthesis**. Built with MediaPipe 21-point 3D hand tracking, damped standing-wave string physics, and a procedural Web Audio API synthesizer.

![License](https://img.shields.io/badge/license-MIT-f5b942)
![MediaPipe](https://img.shields.io/badge/tracking-MediaPipe%20Hands-38bdf8)
![Audio](https://img.shields.io/badge/audio-Web%20Audio%20API-8b7cf6)

![Kinetik Spatial Music Mode](./src/assets/images/readme_hero_music_1798728053664.jpg)

| Mandala Symmetry Mode (8x) | Spatial Air Drums (Rhythm Mode) |
| :---: | :---: |
| ![Mandala Mode](./src/assets/images/readme_mandala_mode_1798728054748.jpg) | ![Rhythm Mode](./src/assets/images/readme_rhythm_particles_1798728054748.jpg) |

## Highlights

- **Kinetic Drawing Mode**:
  - **Pinch (`Thumb + Index`)**: Smooth, depth-sensitive glowing air drawing for up to two hands simultaneously.
  - **Victory Gesture (`Index + Middle`)**: Dynamic brush-thickness caliper controlled by finger spread.
  - **Open Palm**: Spatial eraser (`destination-out` radial brush) to sculpt and refine strokes directly in mid-air.
  - **Fist Hold (`1.2s`) / `S` Key**: Hands-free high-resolution **PNG export** with radial progress indicator.
  - **Color Palettes**: Switch between curated dual-hand palettes (`Solar`, `Aurora`, `Ember`, `Mono`).

- **Spatial Harmonic Strings Mode (`M`)**:
  - **Pinch & Drag in Open Space**: Stretch out a custom tensioned harmonic string at any angle and length.
  - **Resize, Rotate & Retune Live**: Grab either endpoint handle of any string to smoothly change its length, angle, and pitch with real-time acoustic tuning feedback.
  - **Velocity-Sensitive Strumming**: Sweep a single index finger slowly for soft, sustained harmonic pads or strike fast for punchy transients, standing-wave oscillation, acoustic shockwaves, and spark particles.
  - **Physics-Accurate Segment Crossing**: Uses line-segment intersection so even high-speed finger swipes never skip a string.
  - **Studio-Grade Procedural Web Audio Synthesizer**: 4 instruments (`Harp`, `Glass`, `Analog`, `Bass`), 5 musical scales (`Hijaz`, `Pentatonic`, `Minor`, `Dorian`, `Major`), algorithmic convolution hall reverb, stereo feedback delay, stereo panning, and live FFT spectrum visualization.
  - **Instant Constellations**: One-click presets (`Harp`, `Fan`, `Ladder`) for immediate performance.

- **Mandala Symmetry Mode (`2`)**:
  - Real-time **4x / 6x / 8x / 12x** radial kaleidoscope symmetry painting with two hands simultaneously.
  - Export sacred geometry directly to PNG via fist hold (`1.1s`) or `S`.

- **Spatial Air Drums / Rhythm Mode (`4`)**:
  - Ergonomic floating kinetic pads (`6-Pad` / `8-Pad` layouts) with velocity-sensitive **procedural TR-808/909 + FM percussion synthesis** (`Kick`, `Sub`, `Snare`, `Clap`, `Hat`, `Tom L/H`, `Bell`).
  - Zero-latency cached noise buffers, acoustic shockwaves, and bass-reactive ambient pulsing.

- **Particle Vortex / Force Field Mode (`5`)**:
  - Hundreds of additive-glow energy particles flowing in `Vortex`, `Galaxy`, or `Fluid` physics modes.
  - Open hand creates a magnetic swirl, **pinch** collapses particles into a glowing **singularity black hole**, and fast swipes trigger **supernova blasts** with harmonic chimes.

- **Ultra-Low Latency Engine & Resilience**:
  - **One Euro Filter (1€ Filter)** with adaptive fast-motion look-ahead replaces traditional laggy moving-average smoothing.
  - **Dynamic Resolution Downscaling** (`Turbo` 320×180 / `Balanced` 480×270 / `Detail` native, press `P` to cycle) slashes MediaPipe inference latency on 1080p webcams.
  - **Zero `shadowBlur` Renderer**: Multi-pass additive optical glow + pre-allocated landmark coordinate buffers + `desynchronized` opaque canvas context.
  - Live unboxed **FPS** and **inference latency (`ms`)** readout (`tabular-nums`).
  - Graceful camera error handling (`NotFoundError`, `NotAllowedError`, `NotReadableError`, `OverconstrainedError`) with an interactive **Pointer / Touch Fallback Mode** for all 5 modes.

## Architecture

```text
src/
├── audio/
│   └── synthEngine.ts       # Procedural Web Audio synth (strings, TR-808/909 drums, chimes, reverb/delay, FFT)
├── components/
│   └── Hud.tsx              # Minimal frosted-obsidian telemetry, 5-mode dock, speed profile & help drawer
├── core/
│   ├── canvas.ts            # Fast two-pass glow strokes, Mandala symmetry, spatial eraser, PNG export
│   ├── handTracker.ts       # MediaPipe HandLandmarker with downscaled input canvas & in-place mirroring
│   ├── particleField.ts     # High-speed gravity/vortex/galaxy/fluid particle physics engine
│   ├── renderer.ts          # Zero-shadowBlur additive glow layered scene renderer
│   ├── rhythmPads.ts        # Spatial velocity-sensitive air drum pads (6 & 8 pad layouts)
│   └── stringInstrument.ts  # String physics, creation/resize/rotate, pluck detection, particles
├── logic/
│   ├── gestureDetector.ts   # Multi-gesture classifier with One Euro Filter & hysteresis
│   └── oneEuroFilter.ts     # Adaptive 1€ filter with velocity estimation & look-ahead
├── config.ts                # Performance profiles, palettes, scales, voices, presets
├── types.ts                 # Shared TypeScript interfaces
└── App.tsx                  # Desynchronized low-latency rAF loop & pointer/touch fallback
```

## Gesture Controls

| Mode | Gesture | Action |
| :--- | :--- | :--- |
| Draw / Mandala | Thumb + Index pinch | Draw depth-sensitive glowing stroke (mirrored in Mandala) |
| Draw / Mandala | Index + Middle (Peace) | Resize brush thickness via finger spread |
| Draw / Mandala | Open palm | Spatial eraser |
| Draw / Mandala | Hold fist (1.1s) | Export artwork as PNG |
| Music | Pinch & drag (empty area) | Create a new harmonic string |
| Music | Pinch endpoint handle | Resize, rotate, and re-tune string |
| Music | Sweep index finger | Pluck/strum with speed-sensitive dynamics |
| Music | Open palm | Dissolve/delete string |
| Rhythm | Strike floating pad | Velocity-sensitive air drum hit |
| Particles | Open hand / Pinch / Fast swipe | Magnetic swirl / singularity vortex / supernova blast |

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `1` – `5` | Switch modes (`Draw` / `Mandala` / `Music` / `Rhythm` / `Particles`) |
| `M` | Toggle Draw / Music mode |
| `P` | Cycle tracking speed profile (`Turbo` / `Balanced` / `Detail`) |
| `S` | Export canvas as PNG |
| `E` | Toggle eraser tool |
| `C` | Clear canvas, strings, ripples, or reset particles |
| `B` | Cycle backdrop (`Dim` / `Void` / `Camera`) |
| `H` | Toggle FPS & latency telemetry |
| `F` | Toggle fullscreen |
| `I` | Toggle gesture & shortcut guide |
| `Q` | Stop camera session |

## Quick Start (Web App)

```bash
npm install
npm run dev
```

Open `http://localhost:3000` and allow camera permissions — or choose **Continue with Mouse / Touch** if no webcam is connected.

## Python Edition Dependencies

If you are running the original Python/OpenCV desktop implementation, install dependencies from `requirements.txt`:

```bash
pip install -r requirements.txt
```

## Roadmap

- **Two-Hand Pinch Chord Morphing**: Control pitch bend, reverb tail, and filter resonance with your off-hand while strumming.
- **Loop Station & MIDI Out**: Record live kinetic performances and stream Web MIDI to Ableton Live, Logic Pro, or hardware synths.
- **3D Volumetric Strings**: WebGL/Three.js depth-layered holographic strings reacting to real hand `Z` velocity.
- **Multi-User Spatial Jam**: Real-time collaborative drawing and string instruments via WebRTC.
- **Custom Scale & Microtonal Makam Editor**: Support Turkish/Arabic microtonal tuning (Rast, Nihavend, Uşşak, Hicaz).

## License

MIT — open source and free to use, remix, and share.
