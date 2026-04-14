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

  return {
    stream,
    video,
    stop() {
      stream.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    },
  };
}

export function startMirrorLoop(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  onFirstFrame?: (width: number, height: number) => void,
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');

  let stopped = false;
  let announced = false;

  const draw = () => {
    if (stopped) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (w > 0 && h > 0) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.drawImage(video, 0, 0, w, h);
      if (!announced) {
        announced = true;
        onFirstFrame?.(w, h);
      }
    }
  };

  const hasRVFC =
    typeof (video as HTMLVideoElement & { requestVideoFrameCallback?: unknown })
      .requestVideoFrameCallback === 'function';

  if (hasRVFC) {
    const rvfc = (video as HTMLVideoElement & {
      requestVideoFrameCallback: (cb: () => void) => number;
    }).requestVideoFrameCallback;
    const tick = () => {
      draw();
      if (!stopped) rvfc.call(video, tick);
    };
    rvfc.call(video, tick);
  } else {
    const tick = () => {
      draw();
      if (!stopped) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  return () => {
    stopped = true;
  };
}
