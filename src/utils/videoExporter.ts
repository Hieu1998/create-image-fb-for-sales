import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4ArrayBufferTarget } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmArrayBufferTarget } from 'webm-muxer';
import { FacebookRatio } from '../types';
import { getDimensionsForRatio } from './templateHelpers';

export interface VideoFormatInfo {
  mimeType: string;
  extension: 'mp4' | 'webm';
  label: string;
}

/**
 * Video-only MIME candidates ordered by social-media compatibility (MP4 H.264 -> WebM VP9/VP8).
 * Explicitly excludes audio codecs (e.g. mp4a.40.2) because canvas.captureStream() has no audio track.
 */
const PREFERRED_VIDEO_MIME_TYPES: VideoFormatInfo[] = [
  {
    mimeType: 'video/mp4;codecs=avc1',
    extension: 'mp4',
    label: 'MP4 (H.264 Chuẩn Facebook)',
  },
  {
    mimeType: 'video/mp4',
    extension: 'mp4',
    label: 'MP4 (Chuẩn Facebook)',
  },
  {
    mimeType: 'video/webm;codecs=vp9',
    extension: 'webm',
    label: 'WebM (VP9 HD)',
  },
  {
    mimeType: 'video/webm;codecs=vp8',
    extension: 'webm',
    label: 'WebM (VP8)',
  },
  {
    mimeType: 'video/webm',
    extension: 'webm',
    label: 'WebM (Chuẩn Trình Duyệt)',
  },
];

const DEFAULT_BROWSER_FALLBACK_FORMAT: VideoFormatInfo = {
  mimeType: '',
  extension: 'webm',
  label: 'Video Chuẩn Trình Duyệt',
};

/**
 * Returns ordered candidate formats supported by the current browser, ending with a generic
 * browser-default MediaRecorder fallback if requested.
 */
export function getCandidateVideoFormats(
  isTypeSupported?: (mime: string) => boolean,
  includeBrowserDefaultFallback: boolean = true
): VideoFormatInfo[] {
  const checker =
    isTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : null);

  const supported: VideoFormatInfo[] = [];

  if (checker) {
    for (const candidate of PREFERRED_VIDEO_MIME_TYPES) {
      try {
        if (checker(candidate.mimeType)) {
          supported.push(candidate);
        }
      } catch {
        // Ignore probe errors and continue
      }
    }
  }

  if (includeBrowserDefaultFallback) {
    supported.push(DEFAULT_BROWSER_FALLBACK_FORMAT);
  }

  return supported;
}

/**
 * Selects the best browser-supported explicit video MIME type for MediaRecorder.
 * Returns null if no explicit MIME candidate is reported as supported.
 */
export function getSupportedVideoFormat(
  isTypeSupported?: (mime: string) => boolean
): VideoFormatInfo | null {
  const explicit = getCandidateVideoFormats(isTypeSupported, false);
  return explicit[0] ?? null;
}

export const MAX_VIDEO_EXPORT_DURATION_SEC = 180;
export const MIN_VIDEO_EXPORT_DURATION_SEC = 2;

export interface VideoTrimStatus {
  mode: 'full' | 'trim' | 'loop' | 'static';
  sourceSec: number;
  targetSec: number;
  message: string;
}

/**
 * Computes exact safe video export duration in seconds from active video durations or manual override.
 * Preserves full original source durations up to 180s without truncating 25s+ videos to 20s.
 */
export function computeExportDurationSec(
  videoDurations: number[],
  requestedSec?: number | 'auto'
): number {
  if (typeof requestedSec === 'number' && Number.isFinite(requestedSec) && requestedSec > 0) {
    return Math.min(
      MAX_VIDEO_EXPORT_DURATION_SEC,
      Math.max(MIN_VIDEO_EXPORT_DURATION_SEC, Math.round(requestedSec))
    );
  }

  const valid = videoDurations.filter((d) => Number.isFinite(d) && d > 0.5);
  if (valid.length === 0) return 6;
  const maxDur = Math.max(...valid);
  const roundedNatural =
    maxDur - Math.floor(maxDur) < 0.08 ? Math.floor(maxDur) : Math.ceil(maxDur);
  return Math.min(MAX_VIDEO_EXPORT_DURATION_SEC, Math.max(3, roundedNatural));
}

/**
 * Describes how target export duration relates to the active source video duration (full, trim, loop, or static).
 */
export function describeVideoTrimStatus(
  sourceDurations: number[],
  targetDurationSec: number
): VideoTrimStatus {
  const valid = sourceDurations.filter((d) => Number.isFinite(d) && d > 0.5);
  const safeTarget = Math.min(
    MAX_VIDEO_EXPORT_DURATION_SEC,
    Math.max(MIN_VIDEO_EXPORT_DURATION_SEC, Math.round(targetDurationSec))
  );

  if (valid.length === 0) {
    return {
      mode: 'static',
      sourceSec: 0,
      targetSec: safeTarget,
      message: `Đang kết xuất video thời lượng ${safeTarget}s.`,
    };
  }

  const sourceSec = computeExportDurationSec(valid, 'auto');
  if (safeTarget === sourceSec) {
    return {
      mode: 'full',
      sourceSec,
      targetSec: safeTarget,
      message: `Xuất trọn vẹn đúng thời lượng video gốc (${sourceSec}s).`,
    };
  }

  if (safeTarget < sourceSec) {
    return {
      mode: 'trim',
      sourceSec,
      targetSec: safeTarget,
      message: `Cắt chuẩn ${safeTarget}s đầu tiên từ video gốc (${sourceSec}s).`,
    };
  }

  return {
    mode: 'loop',
    sourceSec,
    targetSec: safeTarget,
    message: `Video gốc (${sourceSec}s) sẽ tự lặp mượt mà để đủ ${safeTarget}s.`,
  };
}

export interface ExportVideoOptions {
  ratio: FacebookRatio;
  scaleMultiplier: number;
  fps?: number;
  durationSec: number;
  videoElements: HTMLVideoElement[];
  renderFrame: (canvas: HTMLCanvasElement) => void;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface ExportedVideoResult {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  label: string;
  width: number;
  height: number;
  durationSec: number;
}

async function prepareVideosForExport(videoElements: HTMLVideoElement[]): Promise<void> {
  await Promise.all(
    videoElements.map(
      (video) =>
        new Promise<void>((resolve) => {
          video.muted = true;
          video.loop = true;
          video.playsInline = true;
          video.playbackRate = 1.0;

          try {
            video.pause();
          } catch {
            // Ignore pause state error
          }

          let resolved = false;
          let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

          const cleanupListeners = () => {
            video.removeEventListener('seeked', onSeeked);
            video.removeEventListener('canplay', onReadyToSeek);
            video.removeEventListener('loadeddata', onReadyToSeek);
            if (fallbackTimer) clearTimeout(fallbackTimer);
          };

          const done = () => {
            if (resolved) return;
            resolved = true;
            cleanupListeners();
            resolve();
          };

          const onSeeked = () => {
            if (video.readyState >= 2) {
              done();
            }
          };

          const seekToStart = () => {
            try {
              if (Math.abs(video.currentTime) < 0.02 && video.readyState >= 2) {
                done();
                return;
              }
              video.addEventListener('seeked', onSeeked, { once: true });
              video.currentTime = 0;
            } catch {
              done();
            }
          };

          const onReadyToSeek = () => {
            if (video.readyState >= 2) {
              seekToStart();
            }
          };

          if (video.readyState >= 2) {
            fallbackTimer = setTimeout(done, 700);
            seekToStart();
          } else {
            fallbackTimer = setTimeout(done, 2500);
            video.addEventListener('canplay', onReadyToSeek);
            video.addEventListener('loadeddata', onReadyToSeek);
            try {
              video.load();
            } catch {
              // Ignore reload errors
            }
          }
        })
    )
  );
}

function createMediaRecorderWithFallback(
  stream: MediaStream,
  mimeType: string,
  targetBitrate: number
): MediaRecorder {
  if (mimeType) {
    try {
      return new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: targetBitrate,
      });
    } catch {
      // Retry without explicit bitrate (some mobile browsers reject custom bitrates)
    }

    try {
      return new MediaRecorder(stream, { mimeType });
    } catch {
      // Fall through to browser default MediaRecorder
    }
  }

  return new MediaRecorder(stream);
}

function resolveResultFormat(
  candidate: VideoFormatInfo,
  recorderMimeType: string | undefined
): { mimeType: string; extension: 'mp4' | 'webm'; label: string } {
  const actualMime = (recorderMimeType || candidate.mimeType || 'video/webm').trim();
  const isMp4 = actualMime.toLowerCase().includes('mp4');
  return {
    mimeType: actualMime,
    extension: isMp4 ? 'mp4' : 'webm',
    label: candidate.label || (isMp4 ? 'MP4' : 'WebM'),
  };
}

async function attemptExportWithFormat(
  offscreenCanvas: HTMLCanvasElement,
  format: VideoFormatInfo,
  options: ExportVideoOptions
): Promise<ExportedVideoResult> {
  const { fps = 30, durationSec, scaleMultiplier, videoElements, renderFrame, onProgress, signal } =
    options;

  if (signal?.aborted) {
    throw new Error('Đã hủy quá trình xuất video.');
  }

  await prepareVideosForExport(videoElements);
  renderFrame(offscreenCanvas);

  // Use captureStream(fps) without manual videoTrack.requestFrame() so MediaRecorder preserves exact PTS timing
  const stream = offscreenCanvas.captureStream(fps);
  const targetBitrate =
    fps >= 50
      ? scaleMultiplier >= 1
        ? 6_500_000
        : 4_200_000
      : scaleMultiplier >= 1
      ? 5_000_000
      : 3_200_000;
  const recorder = createMediaRecorderWithFallback(stream, format.mimeType, targetBitrate);

  return new Promise<ExportedVideoResult>((resolve, reject) => {
    const chunks: BlobPart[] = [];
    let rafId = 0;
    let watchdogTimer: ReturnType<typeof setInterval> | null = null;
    let stopTimer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    let stopping = false;
    let lastRenderAt = 0;
    let lastProgressAt = 0;
    let lastPct = 0;
    const durationMs = durationSec * 1000;
    const minPaintGapMs = Math.max(8, Math.floor(1000 / (fps * 1.15)));
    let startTime = performance.now();

    const vfcHandles: Array<{ video: HTMLVideoElement; id: number }> = [];

    const cancelVfc = () => {
      for (const item of vfcHandles) {
        const vidWithVfc = item.video as HTMLVideoElement & {
          cancelVideoFrameCallback?: (handle: number) => void;
        };
        try {
          vidWithVfc.cancelVideoFrameCallback?.(item.id);
        } catch {
          // Ignore cleanup errors
        }
      }
      vfcHandles.length = 0;
    };

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (watchdogTimer) clearInterval(watchdogTimer);
      if (stopTimer) clearTimeout(stopTimer);
      cancelVfc();
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      signal?.removeEventListener('abort', handleAbort);
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // Ignore stop errors on abort
      }
      cleanup();
      reject(new Error('Đã hủy quá trình xuất video.'));
    };

    if (signal?.aborted) {
      handleAbort();
      return;
    }
    signal?.addEventListener('abort', handleAbort, { once: true });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Lỗi khi mã hóa luồng video từ Canvas.'));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();

      const resolved = resolveResultFormat(format, recorder.mimeType);
      const blob = new Blob(chunks, { type: resolved.mimeType });
      if (blob.size === 0) {
        reject(new Error('Tệp video xuất ra bị rỗng (0 byte) với codec hiện tại.'));
        return;
      }

      const url = URL.createObjectURL(blob);
      onProgress?.(100);
      resolve({
        blob,
        url,
        mimeType: resolved.mimeType,
        extension: resolved.extension,
        label: resolved.label,
        width: offscreenCanvas.width,
        height: offscreenCanvas.height,
        durationSec,
      });
    };

    const paintIfDue = (force: boolean = false) => {
      if (settled || stopping) return;
      const now = performance.now();
      if (!force && now - lastRenderAt < minPaintGapMs) {
        return;
      }
      lastRenderAt = now;
      renderFrame(offscreenCanvas);

      const elapsed = now - startTime;
      const pct = Math.min(99, Math.max(1, Math.round((elapsed / durationMs) * 100)));
      if (pct !== lastPct && (now - lastProgressAt >= 120 || pct >= 99)) {
        lastPct = pct;
        lastProgressAt = now;
        onProgress?.(pct);
      }
    };

    const rafLoop = () => {
      if (settled || stopping) return;
      paintIfDue(false);
      if (performance.now() - startTime < durationMs) {
        rafId = requestAnimationFrame(rafLoop);
      }
    };

    try {
      recorder.start(100);
    } catch (startErr) {
      settled = true;
      cleanup();
      reject(
        startErr instanceof Error ? startErr : new Error('Không thể khởi động trình ghi video.')
      );
      return;
    }

    startTime = performance.now();
    onProgress?.(1);
    paintIfDue(true);

    videoElements.forEach((video) => {
      video.play().catch(() => {
        // Ignore autoplay promise rejection
      });

      const vidWithVfc = video as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      };
      if (typeof vidWithVfc.requestVideoFrameCallback === 'function') {
        const registerVfc = () => {
          if (settled || stopping) return;
          const id = vidWithVfc.requestVideoFrameCallback!(() => {
            paintIfDue(false);
            registerVfc();
          });
          vfcHandles.push({ video, id });
        };
        registerVfc();
      }
    });

    rafId = requestAnimationFrame(rafLoop);

    watchdogTimer = setInterval(() => {
      if (settled || stopping) return;
      if (performance.now() - lastRenderAt >= 90) {
        paintIfDue(true);
      }
    }, 100);

    stopTimer = setTimeout(() => {
      stopping = true;
      try {
        renderFrame(offscreenCanvas);
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      } catch (e) {
        if (!settled) {
          settled = true;
          cleanup();
          reject(e instanceof Error ? e : new Error('Không thể hoàn tất đóng gói video.'));
        }
      }
    }, durationMs + 45);
  });
}

function roundEven(n: number): number {
  const r = Math.round(n);
  return Math.max(2, r - (r % 2));
}

async function seekVideosToTime(videoElements: HTMLVideoElement[], targetSec: number, fallbackDurationSec: number): Promise<void> {
  if (videoElements.length === 0) return;

  await Promise.all(
    videoElements.map(
      (video) =>
        new Promise<void>((resolve) => {
          const safeDur =
            Number.isFinite(video.duration) && video.duration > 0.1
              ? video.duration
              : Math.max(0.2, fallbackDurationSec);
          const loopSpan = Math.max(0.05, safeDur - 0.02);
          const wrappedSec = targetSec < loopSpan ? targetSec : targetSec % loopSpan;
          const clampedTarget = Math.max(0, Math.min(loopSpan, wrappedSec));

          if (Math.abs(video.currentTime - clampedTarget) < 0.002 && video.readyState >= 2) {
            resolve();
            return;
          }

          let done = false;
          let timer: ReturnType<typeof setTimeout> | null = null;
          const finish = () => {
            if (done) return;
            done = true;
            if (timer) clearTimeout(timer);
            video.removeEventListener('seeked', finish);
            resolve();
          };

          timer = setTimeout(finish, 350);
          video.addEventListener('seeked', finish, { once: true });
          try {
            video.currentTime = clampedTarget;
          } catch {
            finish();
          }
        })
    )
  );
}

interface WebCodecsCandidate {
  container: 'mp4' | 'webm';
  mimeType: string;
  extension: 'mp4' | 'webm';
  label: string;
  webCodecsCodec: string;
  muxCodec: 'avc' | 'V_VP9' | 'V_VP8';
}

const WEBCODECS_CANDIDATES: WebCodecsCandidate[] = [
  {
    container: 'mp4',
    mimeType: 'video/mp4',
    extension: 'mp4',
    label: 'MP4 (H.264 High · Siêu mượt)',
    webCodecsCodec: 'avc1.64002a',
    muxCodec: 'avc',
  },
  {
    container: 'mp4',
    mimeType: 'video/mp4',
    extension: 'mp4',
    label: 'MP4 (H.264 Main · Chuẩn Facebook)',
    webCodecsCodec: 'avc1.4d002a',
    muxCodec: 'avc',
  },
  {
    container: 'mp4',
    mimeType: 'video/mp4',
    extension: 'mp4',
    label: 'MP4 (H.264 Baseline · Tương thích cao)',
    webCodecsCodec: 'avc1.42001f',
    muxCodec: 'avc',
  },
  {
    container: 'webm',
    mimeType: 'video/webm',
    extension: 'webm',
    label: 'WebM (VP9 HD · Siêu mượt)',
    webCodecsCodec: 'vp09.00.10.08',
    muxCodec: 'V_VP9',
  },
  {
    container: 'webm',
    mimeType: 'video/webm',
    extension: 'webm',
    label: 'WebM (VP8 · Chuẩn Trình Duyệt)',
    webCodecsCodec: 'vp8',
    muxCodec: 'V_VP8',
  },
];

async function tryExportWithWebCodecs(
  offscreenCanvas: HTMLCanvasElement,
  options: ExportVideoOptions
): Promise<ExportedVideoResult | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  const { fps = 30, durationSec, scaleMultiplier, videoElements, renderFrame, onProgress, signal } =
    options;

  if (signal?.aborted) {
    throw new Error('Đã hủy quá trình xuất video.');
  }

  const baseDim = getDimensionsForRatio(options.ratio);
  const encodeWidth = roundEven(baseDim.width * scaleMultiplier);
  const encodeHeight = roundEven(baseDim.height * scaleMultiplier);

  const targetBitrate =
    fps >= 50
      ? scaleMultiplier >= 1
        ? 6_500_000
        : 4_200_000
      : scaleMultiplier >= 1
      ? 5_000_000
      : 3_200_000;

  let chosen: WebCodecsCandidate | null = null;
  let chosenConfig: VideoEncoderConfig | null = null;

  for (const candidate of WEBCODECS_CANDIDATES) {
    const config: VideoEncoderConfig = {
      codec: candidate.webCodecsCodec,
      width: encodeWidth,
      height: encodeHeight,
      bitrate: targetBitrate,
      framerate: fps,
      latencyMode: 'quality',
      ...(candidate.container === 'mp4' ? { avc: { format: 'avc' as const } } : {}),
    };

    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported) {
        chosen = candidate;
        chosenConfig = config;
        break;
      }
    } catch {
      // Probe next codec candidate
    }
  }

  if (!chosen || !chosenConfig) {
    return null;
  }

  await prepareVideosForExport(videoElements);

  let encoderError: Error | null = null;
  const mp4Target = chosen.container === 'mp4' ? new Mp4ArrayBufferTarget() : null;
  const webmTarget = chosen.container === 'webm' ? new WebmArrayBufferTarget() : null;

  const mp4Muxer =
    chosen.container === 'mp4' && mp4Target
      ? new Mp4Muxer({
          target: mp4Target,
          video: {
            codec: 'avc',
            width: encodeWidth,
            height: encodeHeight,
            frameRate: fps,
          },
          fastStart: 'in-memory',
          firstTimestampBehavior: 'offset',
        })
      : null;

  const webmMuxer =
    chosen.container === 'webm' && webmTarget
      ? new WebmMuxer({
          target: webmTarget,
          video: {
            codec: chosen.muxCodec as 'V_VP9' | 'V_VP8',
            width: encodeWidth,
            height: encodeHeight,
            frameRate: fps,
          },
          firstTimestampBehavior: 'offset',
        })
      : null;

  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) {
        mp4Muxer.addVideoChunk(chunk, meta);
      } else if (webmMuxer) {
        webmMuxer.addVideoChunk(chunk, meta);
      }
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error('Lỗi bộ mã hóa WebCodecs.');
    },
  });

  // Prepare an auxiliary even-dimension canvas only if source canvas ends up odd (e.g. 1.91:1 at 720p)
  const evenCopyCanvas = document.createElement('canvas');
  evenCopyCanvas.width = encodeWidth;
  evenCopyCanvas.height = encodeHeight;
  const evenCopyCtx = evenCopyCanvas.getContext('2d', { alpha: false });

  try {
    encoder.configure(chosenConfig);

    const totalFrames = Math.max(1, Math.round(durationSec * fps));
    const frameDurationUs = Math.round(1_000_000 / fps);
    let lastPct = 0;
    onProgress?.(1);

    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) {
        throw new Error('Đã hủy quá trình xuất video.');
      }
      if (encoderError) {
        throw encoderError;
      }

      const targetTimeSec = i / fps;
      await seekVideosToTime(videoElements, targetTimeSec, durationSec);
      renderFrame(offscreenCanvas);

      let frameSource: HTMLCanvasElement = offscreenCanvas;
      if (
        (offscreenCanvas.width !== encodeWidth || offscreenCanvas.height !== encodeHeight) &&
        evenCopyCtx
      ) {
        evenCopyCtx.drawImage(offscreenCanvas, 0, 0, encodeWidth, encodeHeight);
        frameSource = evenCopyCanvas;
      }

      while (encoder.encodeQueueSize >= 8) {
        if (signal?.aborted) {
          throw new Error('Đã hủy quá trình xuất video.');
        }
        if (encoderError) {
          throw encoderError;
        }
        await new Promise((r) => setTimeout(r, 5));
      }

      const timestamp = i * frameDurationUs;
      const frame = new VideoFrame(frameSource, {
        timestamp,
        duration: frameDurationUs,
      });

      const isKeyFrame = i % (fps * 2) === 0;
      try {
        encoder.encode(frame, { keyFrame: isKeyFrame });
      } finally {
        frame.close();
      }

      const pct = Math.min(98, Math.max(1, Math.round(((i + 1) / totalFrames) * 98)));
      if (pct !== lastPct) {
        lastPct = pct;
        onProgress?.(pct);
      }

      if (i % 4 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (encoderError) {
      throw encoderError;
    }

    await encoder.flush();
    onProgress?.(99);

    let buffer: ArrayBuffer;
    if (mp4Muxer && mp4Target) {
      mp4Muxer.finalize();
      buffer = mp4Target.buffer;
    } else if (webmMuxer && webmTarget) {
      webmMuxer.finalize();
      buffer = webmTarget.buffer;
    } else {
      throw new Error('Không khởi tạo được trình đóng gói video.');
    }

    const blob = new Blob([buffer], { type: chosen.mimeType });
    if (blob.size === 0) {
      throw new Error('Tệp video xuất ra bị rỗng (0 byte).');
    }

    const url = URL.createObjectURL(blob);
    onProgress?.(100);
    return {
      blob,
      url,
      mimeType: chosen.mimeType,
      extension: chosen.extension,
      label: chosen.label,
      width: encodeWidth,
      height: encodeHeight,
      durationSec,
    };
  } finally {
    try {
      if (encoder.state !== 'closed') {
        encoder.close();
      }
    } catch {
      // Ignore encoder close errors
    }
  }
}

/**
 * Composites images, playing videos, frame styling, and Zalo CTA onto a DOM-attached offscreen canvas
 * and encodes a playable MP4/WebM file locally with WebCodecs deterministic timing (and MediaRecorder fallback), 100% offline.
 */
export async function exportCanvasVideo(
  options: ExportVideoOptions
): Promise<ExportedVideoResult> {
  const baseDim = getDimensionsForRatio(options.ratio);
  const offscreenCanvas = document.createElement('canvas');
  offscreenCanvas.width = Math.round(baseDim.width * options.scaleMultiplier);
  offscreenCanvas.height = Math.round(baseDim.height * options.scaleMultiplier);

  // Temporarily attach canvas inside viewport at near-zero opacity so Chromium/WebKit compositors never throttle captureStream
  const hiddenHost = document.createElement('div');
  hiddenHost.setAttribute('aria-hidden', 'true');
  hiddenHost.style.position = 'fixed';
  hiddenHost.style.left = '0px';
  hiddenHost.style.top = '0px';
  hiddenHost.style.width = '1px';
  hiddenHost.style.height = '1px';
  hiddenHost.style.overflow = 'hidden';
  hiddenHost.style.opacity = '0.001';
  hiddenHost.style.zIndex = '-1';
  hiddenHost.style.pointerEvents = 'none';
  hiddenHost.appendChild(offscreenCanvas);
  document.body.appendChild(hiddenHost);

  try {
    // Primary path: Frame-accurate deterministic WebCodecs + offline MP4/WebM muxer
    try {
      const webCodecsResult = await tryExportWithWebCodecs(offscreenCanvas, options);
      if (webCodecsResult) {
        return webCodecsResult;
      }
    } catch (webCodecsErr) {
      if (options.signal?.aborted) {
        throw webCodecsErr instanceof Error
          ? webCodecsErr
          : new Error('Đã hủy quá trình xuất video.');
      }
      console.warn(
        'WebCodecs export fallback to MediaRecorder:',
        webCodecsErr instanceof Error ? webCodecsErr.message : webCodecsErr
      );
    }

    // Fallback path: MediaRecorder captureStream
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Trình duyệt hiện tại không hỗ trợ kết xuất video trực tiếp (MediaRecorder).');
    }

    if (typeof offscreenCanvas.captureStream !== 'function') {
      throw new Error('Trình duyệt không hỗ trợ captureStream từ Canvas để xuất video.');
    }

    const candidates = getCandidateVideoFormats(undefined, true);
    let lastError: Error | null = null;

    for (const candidate of candidates) {
      if (options.signal?.aborted) {
        throw new Error('Đã hủy quá trình xuất video.');
      }

      try {
        return await attemptExportWithFormat(offscreenCanvas, candidate, options);
      } catch (err) {
        if (options.signal?.aborted) {
          throw err instanceof Error ? err : new Error('Đã hủy quá trình xuất video.');
        }
        lastError = err instanceof Error ? err : new Error('Lỗi kết xuất video.');
        console.warn(`Codec "${candidate.mimeType || 'default'}" fallback:`, lastError.message);
      }
    }

    throw (
      lastError ??
      new Error('Không thể đóng gói video trên trình duyệt này. Vui lòng thử lại với chất lượng 720p.')
    );
  } finally {
    hiddenHost.remove();
  }
}
