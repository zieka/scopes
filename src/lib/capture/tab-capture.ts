export interface CaptureSession {
  stream: MediaStream;
  video: HTMLVideoElement;
  stop(): void;
}

type GetUserMediaConstraints = MediaStreamConstraints & {
  video: {
    mandatory?: {
      chromeMediaSource: 'tab';
      chromeMediaSourceId: string;
    };
  };
};

export async function startTabCapture(streamId: string): Promise<CaptureSession> {
  const constraints: GetUserMediaConstraints = {
    audio: false,
    video: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: streamId,
      },
    },
  };

  const stream = await navigator.mediaDevices.getUserMedia(
    constraints as unknown as MediaStreamConstraints,
  );

  const video = document.createElement('video');
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('video element error'));
  });

  await video.play();

  let stopped = false;
  return {
    stream,
    video,
    stop() {
      if (stopped) return;
      stopped = true;
      try {
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // ignore — track may already be stopped
          }
        });
      } catch {
        // ignore — stream may already be dead
      }
      try {
        video.srcObject = null;
        video.pause();
      } catch {
        // ignore
      }
    },
  };
}

export interface FrameInfo {
  imageData: ImageData;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
}

export interface AnalysisLoopOptions {
  /** Max width to downsample frames to before analysis. Defaults to 480. */
  maxWidth?: number;
  /** Called once when the first frame is processed. */
  onFirstFrame?: (info: FrameInfo) => void;
  /** Called on every processed frame. */
  onFrame: (info: FrameInfo) => void;
}

/**
 * Drives per-frame capture analysis. Draws each video frame to a hidden,
 * downsampled offscreen canvas, reads back ImageData, and hands it to the
 * caller. Uses requestVideoFrameCallback when available, rAF otherwise.
 */
export function startAnalysisLoop(
  video: HTMLVideoElement,
  options: AnalysisLoopOptions,
): () => void {
  const maxWidth = options.maxWidth ?? 480;
  const offscreen = document.createElement('canvas');
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2d context unavailable');

  let stopped = false;
  let announced = false;

  const process = () => {
    if (stopped) return;
    const sw = video.videoWidth;
    const sh = video.videoHeight;
    if (sw > 0 && sh > 0) {
      const scale = Math.min(1, maxWidth / sw);
      const w = Math.max(1, Math.round(sw * scale));
      const h = Math.max(1, Math.round(sh * scale));
      if (offscreen.width !== w || offscreen.height !== h) {
        offscreen.width = w;
        offscreen.height = h;
      }
      ctx.drawImage(video, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const info: FrameInfo = {
        imageData,
        width: w,
        height: h,
        sourceWidth: sw,
        sourceHeight: sh,
      };
      if (!announced) {
        announced = true;
        options.onFirstFrame?.(info);
      }
      options.onFrame(info);
    }
  };

  type RVFCHost = HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number;
  };
  const host = video as RVFCHost;
  const hasRVFC = typeof host.requestVideoFrameCallback === 'function';

  if (hasRVFC && host.requestVideoFrameCallback) {
    const schedule = host.requestVideoFrameCallback.bind(host);
    const tick = () => {
      process();
      if (!stopped) schedule(tick);
    };
    schedule(tick);
  } else {
    const tick = () => {
      process();
      if (!stopped) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  return () => {
    stopped = true;
  };
}
