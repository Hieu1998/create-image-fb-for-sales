import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Copy,
  Check,
  X,
  Sparkles,
  Film,
  Image as ImageIcon,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { FacebookRatio } from '../types';
import { getDimensionsForRatio } from '../utils/templateHelpers';
import {
  describeVideoTrimStatus,
  ExportedVideoResult,
  getSupportedVideoFormat,
  MAX_VIDEO_EXPORT_DURATION_SEC,
  MIN_VIDEO_EXPORT_DURATION_SEC,
} from '../utils/videoExporter';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  ratio: FacebookRatio;
  hasActiveVideo: boolean;
  activeVideoDurations: number[];
  suggestedVideoDurationSec: number;
  onExport: (format: 'image/png' | 'image/jpeg', quality: number, scaleMultiplier: number) => Promise<string | null>;
  onExportVideo: (
    durationSec: number,
    scaleMultiplier: number,
    fps: number,
    onProgress: (percent: number) => void,
    signal: AbortSignal
  ) => Promise<ExportedVideoResult>;
  previewDataUrl: string;
  onOpenCaptionAI?: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  ratio,
  hasActiveVideo,
  activeVideoDurations,
  suggestedVideoDurationSec,
  onExport,
  onExportVideo,
  previewDataUrl,
  onOpenCaptionAI,
}) => {
  const [exportTab, setExportTab] = useState<'video' | 'image'>(hasActiveVideo ? 'video' : 'image');
  const [format, setFormat] = useState<'image/png' | 'image/jpeg'>('image/png');
  const [scale, setScale] = useState<number>(2);
  const [videoScale, setVideoScale] = useState<number>(1);
  const [videoFps, setVideoFps] = useState<30 | 60>(30);
  const [videoDurationMode, setVideoDurationMode] = useState<'auto' | 5 | 10 | 15 | 30 | 'custom'>('auto');
  const [customDurationSec, setCustomDurationSec] = useState<number>(suggestedVideoDurationSec);
  const [quality] = useState<number>(0.95);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [exportedVideo, setExportedVideo] = useState<ExportedVideoResult | null>(null);
  const [measuredDurationSec, setMeasuredDurationSec] = useState<number | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen) {
      setExportTab(hasActiveVideo ? 'video' : 'image');
      setVideoError(null);
      setVideoProgress(0);
      setMeasuredDurationSec(null);
      setCustomDurationSec(suggestedVideoDurationSec);
    } else {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      if (exportedVideo?.url) {
        URL.revokeObjectURL(exportedVideo.url);
      }
      setExportedVideo(null);
      setMeasuredDurationSec(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, hasActiveVideo]);

  if (!isOpen) return null;

  const baseDim = getDimensionsForRatio(ratio);
  const exportW =
    exportTab === 'video' ? Math.round(baseDim.width * videoScale) : baseDim.width * scale;
  const exportH =
    exportTab === 'video' ? Math.round(baseDim.height * videoScale) : baseDim.height * scale;
  const clampedCustomSec = Math.min(
    MAX_VIDEO_EXPORT_DURATION_SEC,
    Math.max(
      MIN_VIDEO_EXPORT_DURATION_SEC,
      Math.round(Number.isFinite(customDurationSec) ? customDurationSec : suggestedVideoDurationSec)
    )
  );
  const selectedDurationSec =
    videoDurationMode === 'auto'
      ? suggestedVideoDurationSec
      : videoDurationMode === 'custom'
      ? clampedCustomSec
      : videoDurationMode;
  const trimStatus = describeVideoTrimStatus(activeVideoDurations, selectedDurationSec);
  const detectedVideoFormat = getSupportedVideoFormat();

  const triggerVideoDownload = (result: ExportedVideoResult) => {
    const link = document.createElement('a');
    link.download = `haivan-video-${ratio.replace(':', '-')}-${result.width}x${result.height}.${result.extension}`;
    link.href = result.url;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      link.remove();
    }, 1000);
  };

  const handleDownloadImage = async () => {
    try {
      setIsExporting(true);
      const dataUrl = await onExport(format, quality, scale);
      if (!dataUrl) return;

      const link = document.createElement('a');
      link.download = `haivan-phauthuat-thammy-${ratio.replace(':', '-')}-${exportW}x${exportH}.${
        format === 'image/png' ? 'png' : 'jpg'
      }`;
      link.href = dataUrl;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        link.remove();
      }, 1000);
    } catch (err) {
      console.error('Download error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportVideoClick = async () => {
    setVideoError(null);
    setVideoProgress(0);
    setMeasuredDurationSec(null);
    if (exportedVideo?.url) {
      URL.revokeObjectURL(exportedVideo.url);
      setExportedVideo(null);
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      setIsExporting(true);
      const result = await onExportVideo(
        selectedDurationSec,
        videoScale,
        videoFps,
        (pct) => setVideoProgress(pct),
        controller.signal
      );
      setExportedVideo(result);
      triggerVideoDownload(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xuất file video lúc này.';
      if (!controller.signal.aborted) {
        setVideoError(msg);
      }
    } finally {
      setIsExporting(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancelVideoExport = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsExporting(false);
    setVideoProgress(0);
  };

  const handleCopyToClipboard = async () => {
    try {
      setIsExporting(true);
      const dataUrl = await onExport('image/png', 1.0, scale);
      if (!dataUrl) return;

      const parts = dataUrl.split(';base64,');
      const contentType = parts[0].split(':')[1];
      const raw = window.atob(parts[1]);
      const rawLength = raw.length;
      const uInt8Array = new Uint8Array(rawLength);
      for (let i = 0; i < rawLength; ++i) {
        uInt8Array[i] = raw.charCodeAt(i);
      }
      const blob = new Blob([uInt8Array], { type: contentType });

      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      } else {
        setVideoError('Trình duyệt chặn sao chép ảnh trực tiếp, vui lòng bấm Tải Ảnh Về Máy.');
      }
    } catch (err) {
      console.error('Copy clipboard error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-2.5 sm:p-4"
    >
      <div className="w-full max-w-4xl max-h-[92dvh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-y-auto md:overflow-hidden flex flex-col md:flex-row text-slate-200">
        {/* Left Side: Preview Frame (Static snapshot or Exported Video Player) */}
        <div className="flex-1 bg-slate-950 p-3.5 sm:p-5 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-slate-800 relative shrink-0 md:shrink">
          <div className="relative max-h-[220px] sm:max-h-[340px] md:max-h-[480px] max-w-full rounded-xl overflow-hidden shadow-2xl border border-slate-800">
            {exportedVideo ? (
              <video
                data-testid="exported-video-preview"
                src={exportedVideo.url}
                controls
                autoPlay
                loop
                playsInline
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) {
                    setMeasuredDurationSec(d);
                  }
                }}
                onDurationChange={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) {
                    setMeasuredDurationSec(d);
                  }
                }}
                className="max-h-[240px] sm:max-h-[340px] md:max-h-[460px] object-contain"
              />
            ) : previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt="Bản xem trước xuất file"
                className="max-h-[240px] sm:max-h-[340px] md:max-h-[460px] object-contain"
              />
            ) : (
              <div className="w-48 h-48 sm:w-64 sm:h-64 flex items-center justify-center text-slate-500">
                Đang tạo bản xem trước...
              </div>
            )}
          </div>
          <div className="mt-2.5 sm:mt-3 text-xs text-slate-400 flex flex-wrap items-center justify-center gap-2">
            <span>{exportedVideo ? 'Video đã xuất:' : 'Độ phân giải xuất:'}</span>
            <span className="font-mono font-bold text-amber-400">
              {exportW} × {exportH} px
            </span>
            {exportedVideo && (
              <span className="text-emerald-400 font-semibold">
                · {exportedVideo.extension.toUpperCase()} ·{' '}
                {(measuredDurationSec ?? exportedVideo.durationSec).toFixed(1)}s ·{' '}
                {(exportedVideo.blob.size / (1024 * 1024)).toFixed(1)} MB
              </span>
            )}
          </div>
        </div>

        {/* Right Side: Export Settings & Actions */}
        <div className="w-full md:w-96 p-4 sm:p-5 flex flex-col justify-between space-y-3.5 bg-slate-900 md:overflow-y-auto">
          <div className="space-y-3">
            {/* Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
              <div>
                <h3 id="export-modal-title" className="text-base font-bold text-white">
                  {exportTab === 'video' ? 'Xuất Video Đăng Facebook' : 'Xuất Ảnh Đăng Facebook'}
                </h3>
                <p className="text-xs text-slate-400">
                  {exportTab === 'video'
                    ? 'Ghép trọn khung mẫu, chữ Zalo & video chuyển động'
                    : 'Tối ưu sắc nét, không bị nén vỡ'}
                </p>
              </div>
              <button
                onClick={onClose}
                aria-label="Đóng bảng xuất ảnh"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Switcher when active slot contains video */}
            {hasActiveVideo && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setExportTab('video')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    exportTab === 'video'
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Xuất File Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExportTab('image')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    exportTab === 'image'
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Chụp Ảnh Tĩnh</span>
                </button>
              </div>
            )}

            {exportTab === 'video' ? (
              <>
                {/* Video Resolution */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Chất Lượng Video</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: 0.75, label: '720p Tiết kiệm', res: `${Math.round(baseDim.width * 0.75)}px · Nhanh` },
                      { value: 1, label: '1080p HD (Khuyên dùng)', res: `${baseDim.width}px · Sắc nét` },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setVideoScale(opt.value)}
                        className={`p-2.5 rounded-xl text-left border transition-all ${
                          videoScale === opt.value
                            ? 'border-amber-400 bg-amber-500/10 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        <span className="block text-xs font-semibold">{opt.label}</span>
                        <span className="block text-[10px] text-slate-500 mt-0.5">{opt.res}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Video FPS Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Độ Mượt Chuyển Động (FPS)</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: 30 as const, label: '30 FPS (Chuẩn FB)', desc: 'Mượt & tương thích cao' },
                      { value: 60 as const, label: '60 FPS (Siêu mượt)', desc: 'Chuyển động rất mượt' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setVideoFps(opt.value)}
                        className={`p-2 rounded-xl text-left border transition-all ${
                          videoFps === opt.value
                            ? 'border-amber-400 bg-amber-500/10 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        <span className="block text-xs font-semibold">{opt.label}</span>
                        <span className="block text-[10px] text-slate-500 mt-0.5">{opt.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Video Duration & Trim Controls */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300">Thời Lượng Video Xuất</label>
                    {trimStatus.sourceSec > 0 && (
                      <span className="text-[11px] font-medium text-amber-300">
                        Video gốc: {trimStatus.sourceSec}s
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'auto', label: `Theo gốc (${suggestedVideoDurationSec}s)` },
                        { id: 5, label: 'Cắt 5 giây' },
                        { id: 10, label: 'Cắt 10 giây' },
                        { id: 15, label: 'Cắt 15 giây' },
                        { id: 30, label: 'Cắt 30 giây' },
                        { id: 'custom', label: 'Tùy chỉnh...' },
                      ] as const
                    ).map((dur) => (
                      <button
                        key={String(dur.id)}
                        type="button"
                        disabled={isExporting}
                        onClick={() => {
                          setVideoDurationMode(dur.id);
                          if (dur.id === 'custom') {
                            setCustomDurationSec(selectedDurationSec);
                          }
                        }}
                        className={`py-2 px-1.5 rounded-lg text-[11px] font-semibold border transition ${
                          videoDurationMode === dur.id
                            ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                        }`}
                      >
                        {dur.label}
                      </button>
                    ))}
                  </div>

                  {videoDurationMode === 'custom' && (
                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <label htmlFor="custom-duration-input" className="text-[11px] text-slate-300 whitespace-nowrap">
                        Số giây muốn xuất:
                      </label>
                      <input
                        id="custom-duration-input"
                        data-testid="custom-duration-input"
                        type="number"
                        min={MIN_VIDEO_EXPORT_DURATION_SEC}
                        max={MAX_VIDEO_EXPORT_DURATION_SEC}
                        disabled={isExporting}
                        value={customDurationSec}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          setCustomDurationSec(Number.isNaN(val) ? MIN_VIDEO_EXPORT_DURATION_SEC : val);
                        }}
                        className="w-20 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                      />
                      <span className="text-[11px] text-slate-500">(2–180s)</span>
                    </div>
                  )}
                </div>

                {/* Detected Codec & Trim Notice */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1 text-[11px] text-slate-400 leading-relaxed">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-amber-400" />
                    Định dạng đầu ra: {exportedVideo?.label ?? detectedVideoFormat?.label ?? 'MP4 / WebM (Tự động theo trình duyệt)'}
                  </span>
                  <p className="text-amber-200/90 font-medium">{trimStatus.message}</p>
                  <p>
                    Hệ thống kết xuất từng khung hình chuẩn xác ở {videoFps} FPS trực tiếp trên máy (không giật khung).
                  </p>
                </div>

                {/* Video Export Progress */}
                {isExporting && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                      <span className="flex items-center gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang ghép &amp; ghi video...</span>
                      </span>
                      <span className="font-mono">{videoProgress}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden">
                      <div
                        className="h-full bg-amber-400 transition-all duration-200"
                        style={{ width: `${videoProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {videoError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{videoError}</span>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Image Resolution Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Độ Sắc Nét / Kích Thước
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { value: 1, label: '1x Tiêu chuẩn', res: `${baseDim.width}px` },
                      { value: 2, label: '2x Siêu Nét HD', res: `${baseDim.width * 2}px` },
                      { value: 3, label: '3x Ultra 4K', res: `${baseDim.width * 3}px` },
                    ].map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => setScale(s.value)}
                        className={`p-2 rounded-xl text-left border transition-all ${
                          scale === s.value
                            ? 'border-amber-400 bg-amber-500/10 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        <span className="block text-xs font-semibold">{s.label}</span>
                        <span className="block text-[10px] text-slate-500 mt-0.5">{s.res}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Format Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Định Dạng Ảnh</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormat('image/png')}
                      className={`p-2.5 rounded-xl text-left border transition-all ${
                        format === 'image/png'
                          ? 'border-amber-400 bg-amber-500/10 text-white'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <span className="block text-xs font-bold text-amber-300">PNG (Khuyên Dùng)</span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        Chữ &amp; số hotline nét tuyệt đối
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormat('image/jpeg')}
                      className={`p-2.5 rounded-xl text-left border transition-all ${
                        format === 'image/jpeg'
                          ? 'border-amber-400 bg-amber-500/10 text-white'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <span className="block text-xs font-bold">JPEG</span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">Dung lượng nhẹ hơn</span>
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5 text-[11px] text-slate-400 leading-relaxed">
                  <span className="font-semibold text-slate-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Mẹo Đăng Facebook Tương Tác Cao:
                  </span>
                  <p>• Xuất ở độ phân giải <strong>2x HD</strong> để tránh Facebook tự động nén làm mờ da và số điện thoại.</p>
                </div>
              </>
            )}

            {/* Offline & Privacy guarantee */}
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300">
              <span>
                <strong>Xử lý nội bộ 100%:</strong> Hình ảnh và video được ghép trực tiếp trên máy, không gửi lên mạng.
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-3 border-t border-slate-800 bg-slate-900">
            {exportTab === 'video' ? (
              <>
                {isExporting ? (
                  <button
                    type="button"
                    onClick={handleCancelVideoExport}
                    className="w-full py-3 px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200 font-bold text-sm flex items-center justify-center gap-2 transition"
                  >
                    <X className="w-4 h-4" />
                    <span>Hủy Xuất Video</span>
                  </button>
                ) : exportedVideo ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => triggerVideoDownload(exportedVideo)}
                      className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-slate-950 font-bold text-sm hover:brightness-105 active:scale-95 transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>Tải Video (.{exportedVideo.extension}) Về Máy</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportVideoClick}
                      className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Xuất Lại Video Mới</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleExportVideoClick}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-slate-950 font-bold text-sm hover:brightness-105 active:scale-95 transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
                  >
                    <Film className="w-4 h-4" />
                    <span>Tạo &amp; Tải File Video ({selectedDurationSec}s)</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleDownloadImage}
                  disabled={isExporting}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-slate-950 font-bold text-sm hover:brightness-105 active:scale-95 transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExporting ? 'Đang Xử Lý...' : 'Tải Ảnh Về Máy'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyToClipboard}
                  disabled={isExporting}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-medium text-xs flex items-center justify-center gap-2 transition"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-400">Đã Sao Chép! Dán Trực Tiếp Vào Facebook</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-300" />
                      <span>Sao Chép Vào Clipboard (Dán Ngay)</span>
                    </>
                  )}
                </button>
              </>
            )}

            {onOpenCaptionAI && (
              <button
                type="button"
                onClick={onOpenCaptionAI}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 text-amber-300 font-semibold text-xs flex items-center justify-center gap-2 transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>Gợi Ý Caption Facebook (AI)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
