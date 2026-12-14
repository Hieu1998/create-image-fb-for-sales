/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  FacebookRatio,
  ImageAdjustments,
  TemplateDefinition,
  BrandingData,
  MediaSlotState,
  MediaType,
} from './types';
import { TEMPLATES } from './data/templates';
import { SAMPLE_LOGO, SINGLE_FORM_BG, SAMPLE_BEFORE, SAMPLE_AFTER } from './data/presets';
import {
  CanvasMediaInput,
  createFastVideoFrameRenderer,
  renderSurgeryComparisonCanvas,
} from './utils/canvasRenderer';
import { clampImageAdjustments, getTemplateSlotCount } from './utils/templateHelpers';
import {
  computeExportDurationSec,
  exportCanvasVideo,
  ExportedVideoResult,
} from './utils/videoExporter';
import { TopBar } from './components/TopBar';
import { UnifiedControlPanel } from './components/UnifiedControlPanel';
import { InteractiveComparisonPreview } from './components/InteractiveComparisonPreview';
import { ExportModal } from './components/ExportModal';
import { FacebookCaptionModal } from './components/FacebookCaptionModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Sparkles, Edit3 } from 'lucide-react';

const LOCAL_STORAGE_KEY = 'haivan_aesthetic_branding_config_v3';

const DEFAULT_IMAGE_ADJUSTMENTS: ImageAdjustments = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  smoothSkin: 0,
  privacyBar: {
    enabled: false,
    type: 'black_bar',
    yPercent: 36,
    heightPercent: 8,
  },
};

const INITIAL_SLOTS: MediaSlotState[] = [
  { url: SAMPLE_BEFORE, mediaType: 'image', adj: { ...DEFAULT_IMAGE_ADJUSTMENTS } },
  { url: SAMPLE_AFTER, mediaType: 'image', adj: { ...DEFAULT_IMAGE_ADJUSTMENTS } },
  {
    url: SAMPLE_AFTER,
    mediaType: 'image',
    adj: { ...DEFAULT_IMAGE_ADJUSTMENTS, scale: 1.15, offsetY: -12 },
  },
  {
    url: SAMPLE_AFTER,
    mediaType: 'image',
    adj: { ...DEFAULT_IMAGE_ADJUSTMENTS, flipH: true, scale: 1.08 },
  },
];

const DEFAULT_BRANDING: BrandingData = {
  brandName: 'BỆNH VIỆN ĐA KHOA HẢI VÂN',
  subTitle: 'KHOA PHẪU THUẬT THẨM MỸ',
  logoUrl: SAMPLE_LOGO,
  doctorName: 'ThS. BS CKII NGUYỄN VĂN HÙNG',
  doctorTitle: '15+ năm kinh nghiệm PTTM',
  serviceName: 'NÂNG MŨI CẤU TRÚC SURGIFORM S-LINE',
  serviceSubtitle: '👨‍⚕️ Bác sĩ thực hiện: ThS. BS CKII NGUYỄN VĂN HÙNG · 15+ năm kinh nghiệm PTTM',
  serviceFont: 'sans',
  serviceAlign: 'left',
  doctorFont: 'sans',
  doctorAlign: 'left',
  singleLabel: '',
  beforeLabel: 'TRƯỚC PHẪU THUẬT',
  afterLabel: 'SAU 10 NGÀY CẮT CHỈ',
  slot3Label: 'GÓC NGHIÊNG HOÀN THIỆN',
  slot4Label: 'SAU 1 THÁNG ỔN ĐỊNH',
  vsLabel: 'VS',
  hotline: '0988.123.456',
  hotlineLabel: 'TƯ VẤN / ZALO',
  promoText: '⚡ TƯ VẤN 24/7 · NHẬN ƯU ĐÃI THÁNG NÀY',
  address: '128 Nguyễn Trãi, P. Bến Thành, Q.1, TP.HCM',
  website: 'benhvienhaivan.vn',
  fanpage: 'fb.com/benhvienhaivan',
  showAddress: false,
  showSocial: false,
  showDoctor: true,
  showWatermark: true,
  watermarkText: 'BẢN QUYỀN HÌNH ẢNH BV ĐA KHOA HẢI VÂN',
  trustBadge: 'CAM KẾT BẢO HÀNH TRỌN ĐỜI',
  accentColor: '#D4AF37',
  badgeStyle: 'modern_pill',
};

function detectFileMediaType(file: File): MediaType {
  if (file.type.startsWith('video/')) return 'video';
  if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name)) return 'video';
  return 'image';
}

export default function App() {
  const [selectedRatio, setSelectedRatio] = useState<FacebookRatio>('1:1');
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateDefinition>(TEMPLATES[0]);
  const [slots, setSlots] = useState<MediaSlotState[]>(INITIAL_SLOTS);

  const [branding, setBranding] = useState<BrandingData>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const merged: BrandingData = { ...DEFAULT_BRANDING, ...parsed };
        if (!('serviceSubtitle' in parsed) && parsed.doctorName) {
          const docTitle = parsed.doctorTitle ? ` · ${parsed.doctorTitle}` : '';
          merged.serviceSubtitle = `👨‍⚕️ Bác sĩ thực hiện: ${parsed.doctorName}${docTitle}`;
        }
        if (
          typeof parsed.brandName === 'string' &&
          parsed.brandName.includes(' - ') &&
          parsed.subTitle === 'UY TÍN · AN TOÀN · CHUẨN Y KHOA'
        ) {
          const parts = parsed.brandName.split(/\s+-\s+/);
          merged.brandName = parts[0].trim();
          merged.subTitle = parts.slice(1).join(' - ').trim();
        }
        return merged;
      }
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }
    return DEFAULT_BRANDING;
  });

  const [savedNotification, setSavedNotification] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isCaptionModalOpen, setIsCaptionModalOpen] = useState<boolean>(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [mobileView, setMobileView] = useState<'preview' | 'edit'>('preview');
  const [mediaVersion, setMediaVersion] = useState<number>(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const slotMediaRefs = useRef<CanvasMediaInput[]>([null, null, null, null]);
  const loadedKeysRef = useRef<string[]>(['', '', '', '']);
  const createdBlobUrlsRef = useRef<Set<string>>(new Set());
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const refBgImgRef = useRef<HTMLImageElement | null>(null);
  const isVideoPlayingRef = useRef<boolean>(isVideoPlaying);
  isVideoPlayingRef.current = isVideoPlaying;

  const activeSlotCount = getTemplateSlotCount(selectedTemplate.id);
  const activeSlots = slots.slice(0, activeSlotCount);
  const hasActiveVideo = activeSlots.some((s) => s.mediaType === 'video');
  const activeVideoDurations = activeSlots
    .filter((s) => s.mediaType === 'video')
    .map((s) => s.durationSec ?? 0);
  const suggestedVideoDurationSec = computeExportDurationSec(activeVideoDurations, 'auto');

  const loadImage = useCallback((src: string): Promise<HTMLImageElement | null> => {
    return new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      if (
        /^https?:\/\//i.test(src) &&
        typeof window !== 'undefined' &&
        !src.startsWith(window.location.origin)
      ) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => {
        console.warn('Could not load image:', src);
        resolve(null);
      };
      img.src = src;
    });
  }, []);

  // Load local single-frame luxury form backdrop once
  useEffect(() => {
    let isCancelled = false;
    loadImage(SINGLE_FORM_BG).then((img) => {
      if (isCancelled) return;
      refBgImgRef.current = img;
      setMediaVersion((v) => v + 1);
    });
    return () => {
      isCancelled = true;
    };
  }, [loadImage]);

  // Load logo image when logoUrl changes
  useEffect(() => {
    let isCancelled = false;
    loadImage(branding.logoUrl).then((logoImg) => {
      if (isCancelled) return;
      logoImgRef.current = logoImg;
      setMediaVersion((v) => v + 1);
    });
    return () => {
      isCancelled = true;
    };
  }, [branding.logoUrl, loadImage]);

  // Synchronize slot media elements (images & HTMLVideoElements)
  const slotSignature = slots.map((s) => `${s.mediaType}:${s.url}`).join('|');
  useEffect(() => {
    let isCancelled = false;

    slots.forEach((slot, idx) => {
      const key = `${slot.mediaType}:${slot.url}`;
      if (loadedKeysRef.current[idx] === key && slotMediaRefs.current[idx]) {
        return;
      }

      // Clean up previous video element at this slot if switching source
      const prevEl = slotMediaRefs.current[idx];
      if (typeof HTMLVideoElement !== 'undefined' && prevEl instanceof HTMLVideoElement) {
        prevEl.pause();
        prevEl.removeAttribute('src');
        prevEl.load();
      }

      loadedKeysRef.current[idx] = key;

      if (!slot.url) {
        slotMediaRefs.current[idx] = null;
        setMediaVersion((v) => v + 1);
        return;
      }

      if (slot.mediaType === 'video') {
        const video = document.createElement('video');
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'auto';
        if (
          /^https?:\/\//i.test(slot.url) &&
          typeof window !== 'undefined' &&
          !slot.url.startsWith(window.location.origin)
        ) {
          video.crossOrigin = 'anonymous';
        }

        const syncDuration = () => {
          if (isCancelled || loadedKeysRef.current[idx] !== key) return;
          const dur =
            Number.isFinite(video.duration) && video.duration > 0 ? video.duration : undefined;
          if (dur !== undefined) {
            setSlots((prev) =>
              prev.map((item, sIdx) =>
                sIdx === idx && item.url === slot.url && item.durationSec !== dur
                  ? { ...item, durationSec: dur }
                  : item
              )
            );
          }
        };

        const handleReady = () => {
          if (isCancelled || loadedKeysRef.current[idx] !== key) return;
          slotMediaRefs.current[idx] = video;
          syncDuration();
          if (isVideoPlayingRef.current) {
            video.play().catch(() => {
              // Ignore autoplay rejection
            });
          }
          setMediaVersion((v) => v + 1);
        };

        video.addEventListener('loadedmetadata', syncDuration);
        video.addEventListener('durationchange', syncDuration);
        video.addEventListener('loadeddata', handleReady, { once: true });
        video.addEventListener('canplay', handleReady, { once: true });
        video.addEventListener('error', () => {
          if (isCancelled) return;
          console.warn('Could not load video:', slot.url);
        });

        video.src = slot.url;
        video.load();
        slotMediaRefs.current[idx] = video;
      } else {
        loadImage(slot.url).then((img) => {
          if (isCancelled || loadedKeysRef.current[idx] !== key) return;
          slotMediaRefs.current[idx] = img;
          setMediaVersion((v) => v + 1);
        });
      }
    });

    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotSignature, loadImage]);

  // Revoke unused blob URLs and pause video elements on unmount
  useEffect(() => {
    const activeUrls = new Set(slots.map((s) => s.url));
    createdBlobUrlsRef.current.forEach((blobUrl) => {
      if (!activeUrls.has(blobUrl)) {
        URL.revokeObjectURL(blobUrl);
        createdBlobUrlsRef.current.delete(blobUrl);
      }
    });
  }, [slots]);

  useEffect(() => {
    return () => {
      slotMediaRefs.current.forEach((el) => {
        if (typeof HTMLVideoElement !== 'undefined' && el instanceof HTMLVideoElement) {
          el.pause();
          el.removeAttribute('src');
        }
      });
      createdBlobUrlsRef.current.forEach((blobUrl) => {
        URL.revokeObjectURL(blobUrl);
      });
      createdBlobUrlsRef.current.clear();
    };
  }, []);

  // Auto-persist branding changes to localStorage (skip ephemeral blob URLs)
  useEffect(() => {
    try {
      const toSave = {
        ...branding,
        logoUrl: branding.logoUrl.startsWith('blob:') ? SAMPLE_LOGO : branding.logoUrl,
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(toSave));
    } catch (e) {
      console.warn('LocalStorage auto-save error:', e);
    }
  }, [branding]);

  const paintCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement, scaleMultiplier = 1) => {
      renderSurgeryComparisonCanvas({
        canvas: targetCanvas,
        ratio: selectedRatio,
        template: selectedTemplate,
        beforeImg: slotMediaRefs.current[0] ?? null,
        afterImg: slotMediaRefs.current[1] ?? null,
        slotMedias: slotMediaRefs.current,
        logoImg: logoImgRef.current,
        refBgImg: refBgImgRef.current,
        beforeAdj: slots[0].adj,
        afterAdj: slots[1].adj,
        slotAdjs: slots.map((s) => s.adj),
        branding,
        scaleMultiplier,
      });
    },
    [selectedRatio, selectedTemplate, slots, branding]
  );

  const triggerCanvasRender = useCallback(() => {
    if (!canvasRef.current) return;
    setIsRendering(true);

    try {
      paintCanvas(canvasRef.current, 1);

      if (isExportModalOpen) {
        try {
          setPreviewDataUrl(canvasRef.current.toDataURL('image/png'));
        } catch (e) {
          console.warn('Canvas export preview warning:', e);
        }
      }
    } finally {
      setIsRendering(false);
    }
  }, [paintCanvas, mediaVersion, mobileView, isExportModalOpen]);

  useEffect(() => {
    triggerCanvasRender();
  }, [triggerCanvasRender]);

  // Continuous ~30fps live animation loop while any active video slot is playing
  useEffect(() => {
    if (!hasActiveVideo || !isVideoPlaying || isExportModalOpen) return;

    let rafId = 0;
    let lastDrawTime = 0;

    const loop = (now: number) => {
      if (now - lastDrawTime >= 33) {
        lastDrawTime = now;
        if (canvasRef.current) {
          paintCanvas(canvasRef.current, 1);
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [hasActiveVideo, isVideoPlaying, isExportModalOpen, paintCanvas]);

  const handleToggleVideoPlay = useCallback(() => {
    setIsVideoPlaying((prev) => {
      const next = !prev;
      slotMediaRefs.current.slice(0, activeSlotCount).forEach((el) => {
        if (typeof HTMLVideoElement !== 'undefined' && el instanceof HTMLVideoElement) {
          if (next) {
            el.play().catch(() => {});
          } else {
            el.pause();
          }
        }
      });
      return next;
    });
  }, [activeSlotCount]);

  const handleRestartVideos = useCallback(() => {
    setIsVideoPlaying(true);
    slotMediaRefs.current.slice(0, activeSlotCount).forEach((el) => {
      if (typeof HTMLVideoElement !== 'undefined' && el instanceof HTMLVideoElement) {
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek errors before ready
        }
        el.play().catch(() => {});
      }
    });
  }, [activeSlotCount]);

  const handleOpenExportModal = () => {
    if (canvasRef.current) {
      try {
        paintCanvas(canvasRef.current, 1);
        setPreviewDataUrl(canvasRef.current.toDataURL('image/png'));
      } catch (e) {
        console.warn('Canvas export preview warning:', e);
      }
    }
    setIsExportModalOpen(true);
  };

  const handleChangeSlotAdj = useCallback((slotIndex: number, patch: Partial<ImageAdjustments>) => {
    setSlots((prev) =>
      prev.map((slot, idx) =>
        idx === slotIndex ? { ...slot, adj: clampImageAdjustments(patch, slot.adj) } : slot
      )
    );
  }, []);

  const handleResetSlotAdj = useCallback((slotIndex: number) => {
    setSlots((prev) =>
      prev.map((slot, idx) =>
        idx === slotIndex ? { ...slot, adj: { ...DEFAULT_IMAGE_ADJUSTMENTS } } : slot
      )
    );
  }, []);

  const handleUploadSlotMedia = useCallback((slotIndex: number, file: File) => {
    const mediaType = detectFileMediaType(file);
    const url = URL.createObjectURL(file);
    createdBlobUrlsRef.current.add(url);

    setSlots((prev) =>
      prev.map((slot, idx) =>
        idx === slotIndex
          ? {
              url,
              mediaType,
              adj: { ...DEFAULT_IMAGE_ADJUSTMENTS },
              durationSec: undefined,
            }
          : slot
      )
    );

    if (mediaType === 'video') {
      setIsVideoPlaying(true);
    }
  }, []);

  const handleSwapSlots = useCallback((indexA: number, indexB: number) => {
    setSlots((prev) => {
      const next = [...prev];
      const temp = next[indexA];
      next[indexA] = next[indexB];
      next[indexB] = temp;
      return next;
    });
  }, []);

  const handleUploadLogo = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBranding((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.onerror = () => {
      const url = URL.createObjectURL(file);
      createdBlobUrlsRef.current.add(url);
      setBranding((prev) => ({ ...prev, logoUrl: url }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBranding = () => {
    try {
      const toSave = {
        ...branding,
        logoUrl: branding.logoUrl.startsWith('blob:') ? SAMPLE_LOGO : branding.logoUrl,
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(toSave));
      setSavedNotification(true);
      setTimeout(() => setSavedNotification(false), 3000);
    } catch (e) {
      console.warn('Could not save branding:', e);
    }
  };

  const handleExportHighRes = async (
    format: 'image/png' | 'image/jpeg',
    quality: number,
    scaleMultiplier: number
  ): Promise<string | null> => {
    const offscreenCanvas = document.createElement('canvas');
    paintCanvas(offscreenCanvas, scaleMultiplier);
    return offscreenCanvas.toDataURL(format, quality);
  };

  const handleExportVideo = async (
    durationSec: number,
    scaleMultiplier: number,
    fps: number,
    onProgress: (percent: number) => void,
    signal: AbortSignal
  ): Promise<ExportedVideoResult> => {
    const videoElements = slotMediaRefs.current
      .slice(0, activeSlotCount)
      .filter(
        (el): el is HTMLVideoElement =>
          typeof HTMLVideoElement !== 'undefined' && el instanceof HTMLVideoElement
      );

    const fastRenderFrame = createFastVideoFrameRenderer({
      ratio: selectedRatio,
      template: selectedTemplate,
      beforeImg: slotMediaRefs.current[0] ?? null,
      afterImg: slotMediaRefs.current[1] ?? null,
      slotMedias: slotMediaRefs.current,
      logoImg: logoImgRef.current,
      refBgImg: refBgImgRef.current,
      beforeAdj: slots[0].adj,
      afterAdj: slots[1].adj,
      slotAdjs: slots.map((s) => s.adj),
      branding,
      scaleMultiplier,
    });

    try {
      return await exportCanvasVideo({
        ratio: selectedRatio,
        scaleMultiplier,
        fps,
        durationSec,
        videoElements,
        renderFrame: fastRenderFrame,
        onProgress,
        signal,
      });
    } finally {
      if (isVideoPlayingRef.current) {
        videoElements.forEach((v) => {
          v.play().catch(() => {
            // Ignore autoplay resume error
          });
        });
      }
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#070b14] text-slate-100 flex flex-col font-sans overflow-x-hidden">
      {/* 1. Sticky Header + Mobile Switcher Bar */}
      <div className="sticky top-0 z-40">
        <TopBar
          onOpenExport={handleOpenExportModal}
          selectedRatio={selectedRatio}
          onSelectRatio={setSelectedRatio}
          hasActiveVideo={hasActiveVideo}
        />

        {/* Mobile Switcher Bar */}
        <div className="lg:hidden flex items-center gap-1.5 p-1.5 bg-slate-900/95 backdrop-blur-md border-b border-slate-800">
          <button
            onClick={() => setMobileView('preview')}
            className={`flex-1 py-2.5 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
              mobileView === 'preview'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white bg-slate-950/40'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Xem Ảnh & Đổi Mẫu</span>
          </button>
          <button
            onClick={() => setMobileView('edit')}
            className={`flex-1 py-2.5 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
              mobileView === 'edit'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white bg-slate-950/40'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Nhập Thông Tin & Tải Ảnh</span>
          </button>
        </div>
      </div>

      {/* 2. Main Workspace Layout */}
      <main className="flex-1 flex flex-col lg:flex-row lg:overflow-hidden max-w-[1600px] w-full mx-auto">
        {/* Left Side: Direct Unified Input Panel (Media Slots, Brand, Service, Hotline) */}
        <aside
          className={`w-full lg:w-[440px] bg-slate-950/70 lg:border-r border-slate-800 flex-col shrink-0 lg:max-h-[calc(100vh-65px)] overflow-y-auto pb-8 lg:pb-0 ${
            mobileView === 'edit' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <UnifiedControlPanel
            activeSlotCount={activeSlotCount}
            slots={slots}
            onUploadSlotMedia={handleUploadSlotMedia}
            onChangeSlotAdj={handleChangeSlotAdj}
            onResetSlotAdj={handleResetSlotAdj}
            onSwapSlots={handleSwapSlots}
            branding={branding}
            onChangeBranding={(data) => setBranding((p) => ({ ...p, ...data }))}
            onUploadLogo={handleUploadLogo}
            onSaveToLocalStorage={handleSaveBranding}
            savedNotification={savedNotification}
            onGoToPreview={() => setMobileView('preview')}
            onOpenCaptionAI={() => setIsCaptionModalOpen(true)}
          />
        </aside>

        {/* Center / Right: Live Canvas Preview with Instant Template Selector underneath! */}
        <section
          className={`flex-1 bg-gradient-to-b from-[#090d19] to-[#04060c] items-start lg:items-center justify-center relative pb-8 lg:pb-0 ${
            mobileView === 'preview' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <InteractiveComparisonPreview
            canvasRef={canvasRef}
            selectedRatio={selectedRatio}
            onSelectRatio={setSelectedRatio}
            template={selectedTemplate}
            onSelectTemplate={setSelectedTemplate}
            onOpenExport={handleOpenExportModal}
            onOpenCaptionAI={() => setIsCaptionModalOpen(true)}
            isRendering={isRendering}
            activeSlotCount={activeSlotCount}
            slots={slots}
            onChangeSlotAdj={handleChangeSlotAdj}
            onResetSlotAdj={handleResetSlotAdj}
            hasActiveVideo={hasActiveVideo}
            isVideoPlaying={isVideoPlaying}
            onToggleVideoPlay={handleToggleVideoPlay}
            onRestartVideos={handleRestartVideos}
          />
        </section>
      </main>

      {/* 3. Export Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        ratio={selectedRatio}
        hasActiveVideo={hasActiveVideo}
        activeVideoDurations={activeVideoDurations}
        suggestedVideoDurationSec={suggestedVideoDurationSec}
        onExport={handleExportHighRes}
        onExportVideo={handleExportVideo}
        previewDataUrl={previewDataUrl}
        onOpenCaptionAI={() => {
          setIsExportModalOpen(false);
          setIsCaptionModalOpen(true);
        }}
      />

      {/* 4. AI Facebook Caption Generator Modal */}
      <FacebookCaptionModal
        isOpen={isCaptionModalOpen}
        onClose={() => setIsCaptionModalOpen(false)}
        branding={branding}
      />

      <OfflineIndicator />
    </div>
  );
}
