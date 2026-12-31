/** Performans Video Kaydedici — Canvas (60 FPS) + Canlı Web Audio -> WebM */

export class PerformanceRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAtMs = 0;

  isSupported(): boolean {
    return (
      typeof MediaRecorder !== 'undefined' &&
      typeof HTMLCanvasElement !== 'undefined' &&
      'captureStream' in HTMLCanvasElement.prototype
    );
  }

  isRecording(): boolean {
    return this.recorder !== null && this.recorder.state === 'recording';
  }

  getElapsedSec(): number {
    if (!this.isRecording()) return 0;
    return (performance.now() - this.startedAtMs) / 1000;
  }

  start(canvas: HTMLCanvasElement, audioStream: MediaStream | null): boolean {
    if (!this.isSupported() || this.isRecording()) return false;

    const videoStream = canvas.captureStream(60);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }
    const combined = new MediaStream(tracks);

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) =>
      MediaRecorder.isTypeSupported(m),
    );

    try {
      this.chunks = [];
      const recorder = mimeType
        ? new MediaRecorder(combined, {
            mimeType,
            videoBitsPerSecond: 4_500_000,
          })
        : new MediaRecorder(combined);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.chunks.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        link.download = `kinetik-performans-${stamp}.webm`;
        link.href = url;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        this.chunks = [];
        this.recorder = null;
      };

      recorder.start(200);
      this.recorder = recorder;
      this.startedAtMs = performance.now();
      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.stop();
    }
  }
}
