import { BrandingData, FacebookRatio, ImageAdjustments, TemplateDefinition, StickerItem } from '../types';
import {
  calculateMultiSlotBounds,
  calculateSideBySideBounds,
  formatPhoneNumber,
  getAlignedTextX,
  getDimensionsForRatio,
  getTemplateLayoutConfig,
  getTemplateSlotCount,
  isMinimalOnlyTemplate,
  RectBounds,
  resolveFontFamily,
} from './templateHelpers';

function stripLuxuryEmoji(val: string): string {
  if (!val) return '';
  return val.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]+/gu, '').replace(/\s{2,}/g, ' ').trim();
}

export type CanvasMediaInput = HTMLImageElement | HTMLVideoElement | null;

export interface RenderCanvasOptions {
  canvas: HTMLCanvasElement;
  ratio: FacebookRatio;
  template: TemplateDefinition;
  beforeImg: CanvasMediaInput;
  afterImg: CanvasMediaInput;
  slotMedias?: CanvasMediaInput[];
  logoImg: HTMLImageElement | null;
  refBgImg?: HTMLImageElement | null;
  beforeAdj: ImageAdjustments;
  afterAdj: ImageAdjustments;
  slotAdjs?: ImageAdjustments[];
  branding: BrandingData;
  scaleMultiplier?: number;
  skipBackgroundFill?: boolean;
  slotHolePunchOnly?: boolean;
  canvasAlpha?: boolean;
}

function getMediaDimensions(media: CanvasMediaInput): { width: number; height: number } | null {
  if (!media) return null;
  if (typeof HTMLVideoElement !== 'undefined' && media instanceof HTMLVideoElement) {
    if (media.readyState < 2 || media.videoWidth === 0 || media.videoHeight === 0) {
      return null;
    }
    return { width: media.videoWidth, height: media.videoHeight };
  }
  const img = media as HTMLImageElement;
  if (!img.naturalWidth || !img.naturalHeight) return null;
  return { width: img.naturalWidth, height: img.naturalHeight };
}

/**
 * Draw image or playing video frame with zoom, pan, rotate, flip, and privacy bar
 */
function drawTransformedMedia(
  ctx: CanvasRenderingContext2D,
  media: CanvasMediaInput,
  targetRect: RectBounds,
  adj: ImageAdjustments,
  slotHolePunchOnly: boolean = false
) {
  if (slotHolePunchOnly) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    ctx.fillRect(targetRect.x, targetRect.y, targetRect.width, targetRect.height);
    ctx.restore();
    return;
  }

  const dims = getMediaDimensions(media);
  if (!media || !dims) {
    // Subtle dark satin placeholder while video frame initializes
    ctx.save();
    ctx.fillStyle = '#0F1524';
    ctx.fillRect(targetRect.x, targetRect.y, targetRect.width, targetRect.height);
    ctx.restore();
    return;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.save();

  ctx.beginPath();
  ctx.rect(targetRect.x, targetRect.y, targetRect.width, targetRect.height);
  ctx.clip();

  const mediaAspect = dims.width / dims.height;
  const targetAspect = targetRect.width / targetRect.height;
  let baseW: number;
  let baseH: number;

  if (mediaAspect > targetAspect) {
    baseH = targetRect.height;
    baseW = targetRect.height * mediaAspect;
  } else {
    baseW = targetRect.width;
    baseH = targetRect.width / mediaAspect;
  }

  const centerX = targetRect.x + targetRect.width / 2 + adj.offsetX;
  const centerY = targetRect.y + targetRect.height / 2 + adj.offsetY;

  ctx.translate(centerX, centerY);

  if (adj.rotation !== 0) {
    ctx.rotate((adj.rotation * Math.PI) / 180);
  }

  const scaleX = (adj.flipH ? -1 : 1) * adj.scale;
  const scaleY = (adj.flipV ? -1 : 1) * adj.scale;
  ctx.scale(scaleX, scaleY);

  const filters: string[] = [];
  if (adj.brightness !== 100) filters.push(`brightness(${adj.brightness}%)`);
  if (adj.contrast !== 100) filters.push(`contrast(${adj.contrast}%)`);
  if (adj.saturation !== 100) filters.push(`saturate(${adj.saturation}%)`);
  if (filters.length > 0) {
    ctx.filter = filters.join(' ');
  }

  const drawW = baseW;
  const drawH = baseH;
  ctx.drawImage(media, -drawW / 2, -drawH / 2, drawW, drawH);

  ctx.filter = 'none';

  if (adj.smoothSkin > 0) {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = adj.smoothSkin / 150;
    ctx.drawImage(media, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.globalAlpha = 1.0;
    ctx.globalCompositeOperation = 'source-over';
  }

  if (adj.privacyBar.enabled) {
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(targetRect.x, targetRect.y, targetRect.width, targetRect.height);
    ctx.clip();

    const barY = targetRect.y + (targetRect.height * adj.privacyBar.yPercent) / 100;
    const barHeight = Math.max(34, (targetRect.height * adj.privacyBar.heightPercent) / 100);
    const barWidth = targetRect.width * 0.74;
    const barX = targetRect.x + (targetRect.width - barWidth) / 2;

    if (adj.privacyBar.type === 'black_bar') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(barX, barY - barHeight / 2, barWidth, barHeight, 8);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.font = 'bold 13px Montserrat, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BẢO MẬT HÌNH ẢNH KHÁCH HÀNG', barX + barWidth / 2, barY, barWidth - 16);
    } else {
      ctx.fillStyle = 'rgba(200, 215, 235, 0.65)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.roundRect(barX, barY - barHeight / 2, barWidth, barHeight, 6);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.restore();
}

/**
 * Draw distinctive slot badges tailored per template style with optional maxWidth clamping for 3/4-slot layouts
 */
function drawStylizedBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  isAfter: boolean,
  template: TemplateDefinition,
  maxBadgeWidth?: number
) {
  if (!text.trim()) return;

  ctx.save();

  const isCompact = typeof maxBadgeWidth === 'number' && maxBadgeWidth < 330;
  const fontSize = isCompact ? 17 : 22;
  ctx.font = `bold ${fontSize}px Montserrat, "Plus Jakarta Sans", sans-serif`;
  const textMetrics = ctx.measureText(text);
  const paddingX = isCompact ? 18 : 26;
  const minW = isCompact ? 140 : 210;
  const rawW = Math.max(textMetrics.width + paddingX * 2, minW);
  const badgeWidth = maxBadgeWidth ? Math.min(maxBadgeWidth, rawW) : rawW;
  const badgeHeight = isCompact ? 38 : 48;
  const maxTextW = Math.max(60, badgeWidth - 24);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;

  const isGoldStyle =
    template.id === 'luxury_gold' ||
    template.id === 'minimal_luxe_gold' ||
    template.id === 'triptych_luxury_gold' ||
    template.id === 'triptych_editorial_hero' ||
    template.id === 'quad_luxury_gold' ||
    template.id === 'quad_minimal_zalo';

  const isIvoryStyle =
    template.id === 'minimal_silk_ivory' ||
    template.id === 'triptych_silk_ivory' ||
    template.id === 'quad_clinical_strip';

  if (isGoldStyle) {
    const slant = template.id === 'minimal_luxe_gold' || isCompact ? 9 : 14;
    const bgGrad = ctx.createLinearGradient(x - badgeWidth / 2, y, x + badgeWidth / 2, y);
    if (isAfter) {
      bgGrad.addColorStop(0, '#AA771C');
      bgGrad.addColorStop(0.3, '#F9E79F');
      bgGrad.addColorStop(0.7, '#D4AF37');
      bgGrad.addColorStop(1, '#8A5D10');
    } else {
      bgGrad.addColorStop(0, '#0C0B0E');
      bgGrad.addColorStop(1, '#1C1922');
    }
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.moveTo(x - badgeWidth / 2 - slant, y - badgeHeight / 2);
    ctx.lineTo(x + badgeWidth / 2 + slant, y - badgeHeight / 2);
    ctx.lineTo(x + badgeWidth / 2, y + badgeHeight / 2);
    ctx.lineTo(x - badgeWidth / 2, y + badgeHeight / 2);
    ctx.closePath();
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isAfter ? '#FFFBEB' : '#D4AF37';
    ctx.stroke();

    ctx.fillStyle = isAfter ? '#090D16' : '#F7E7CE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1, maxTextW);
  } else if (isIvoryStyle) {
    ctx.shadowColor = 'rgba(30, 24, 26, 0.16)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;

    if (isAfter) {
      const bgGrad = ctx.createLinearGradient(x - badgeWidth / 2, y, x + badgeWidth / 2, y);
      bgGrad.addColorStop(0, '#B76E79');
      bgGrad.addColorStop(1, '#D38C96');
      ctx.fillStyle = bgGrad;
    } else {
      ctx.fillStyle = 'rgba(255, 253, 250, 0.94)';
    }

    ctx.beginPath();
    ctx.roundRect(x - badgeWidth / 2, y - badgeHeight / 2, badgeWidth, badgeHeight, 22);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isAfter ? 'rgba(255, 255, 255, 0.6)' : '#DFD3C8';
    ctx.stroke();

    ctx.fillStyle = isAfter ? '#FFFFFF' : '#3E3330';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1, maxTextW);
  } else if (template.id === 'minimal_diagonal_prism') {
    const slant = 16;
    const bgGrad = ctx.createLinearGradient(x - badgeWidth / 2, y, x + badgeWidth / 2, y);
    if (isAfter) {
      bgGrad.addColorStop(0, '#BE185D');
      bgGrad.addColorStop(0.55, '#DB2777');
      bgGrad.addColorStop(1, '#9333EA');
    } else {
      bgGrad.addColorStop(0, 'rgba(9, 12, 24, 0.88)');
      bgGrad.addColorStop(1, 'rgba(24, 29, 52, 0.9)');
    }
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.moveTo(x - badgeWidth / 2 + slant, y - badgeHeight / 2);
    ctx.lineTo(x + badgeWidth / 2 + slant, y - badgeHeight / 2);
    ctx.lineTo(x + badgeWidth / 2 - slant, y + badgeHeight / 2);
    ctx.lineTo(x - badgeWidth / 2 - slant, y + badgeHeight / 2);
    ctx.closePath();
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isAfter ? 'rgba(248, 250, 252, 0.7)' : 'rgba(226, 232, 240, 0.35)';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1, maxTextW);
  } else if (template.id === 'minimal_arch_editorial') {
    const smallW = Math.max(textMetrics.width + 42, 190);
    const smallH = 44;
    const bgGrad = ctx.createLinearGradient(x - smallW / 2, y, x + smallW / 2, y);
    if (isAfter) {
      bgGrad.addColorStop(0, '#B5844A');
      bgGrad.addColorStop(0.5, '#F3DFC1');
      bgGrad.addColorStop(1, '#C89D66');
    } else {
      bgGrad.addColorStop(0, 'rgba(6, 18, 16, 0.92)');
      bgGrad.addColorStop(1, 'rgba(13, 35, 30, 0.95)');
    }
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(x - smallW / 2, y - smallH / 2, smallW, smallH, 22);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isAfter ? '#FFF8EB' : '#C89D66';
    ctx.stroke();

    ctx.fillStyle = isAfter ? '#061210' : '#F3DFC1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1, maxTextW);
  } else if (template.id === 'diagonal_split') {
    const slant = 18;
    const bgGrad = ctx.createLinearGradient(x - badgeWidth / 2, y, x + badgeWidth / 2, y);
    if (isAfter) {
      bgGrad.addColorStop(0, '#EC4899');
      bgGrad.addColorStop(1, '#8B5CF6');
    } else {
      bgGrad.addColorStop(0, '#1E1B4B');
      bgGrad.addColorStop(1, '#312E81');
    }
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.moveTo(x - badgeWidth / 2 + slant, y - badgeHeight / 2);
    ctx.lineTo(x + badgeWidth / 2 + slant, y - badgeHeight / 2);
    ctx.lineTo(x + badgeWidth / 2 - slant, y + badgeHeight / 2);
    ctx.lineTo(x - badgeWidth / 2 - slant, y + badgeHeight / 2);
    ctx.closePath();
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1, maxTextW);
  } else {
    const bgGrad = ctx.createLinearGradient(x - badgeWidth / 2, y, x + badgeWidth / 2, y);
    if (isAfter) {
      bgGrad.addColorStop(0, template.primaryColor);
      bgGrad.addColorStop(1, template.secondaryColor);
    } else {
      bgGrad.addColorStop(0, 'rgba(15, 23, 42, 0.9)');
      bgGrad.addColorStop(1, 'rgba(30, 41, 59, 0.95)');
    }
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(x - badgeWidth / 2, y - badgeHeight / 2, badgeWidth, badgeHeight, 26);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isAfter ? '#FFFFFF' : 'rgba(255, 255, 255, 0.3)';
    ctx.stroke();

    ctx.fillStyle = isAfter ? '#05070D' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1, maxTextW);
  }

  ctx.restore();
}

/**
 * Draw diamond VS / center emblem for luxury seams
 */
function drawDiamondVsMedallion(
  ctx: CanvasRenderingContext2D,
  vsText: string,
  cx: number,
  cy: number,
  fillBg: string,
  borderColor: string,
  textColor: string,
  size: number = 22
) {
  if (!vsText) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = fillBg;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-size, -size, size * 2, size * 2, 6);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = textColor;
  ctx.font = 'bold 13px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(vsText, 0, 1, size * 1.8);
  ctx.restore();
}

/**
 * Draw crisp vector telephone handset icon on Canvas 2D
 */
function drawVectorPhoneIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = radius / 12;
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-6.5, -8.5);
  ctx.quadraticCurveTo(-8.5, -8.5, -8.5, -6.2);
  ctx.bezierCurveTo(-8.5, 2.2, -2.2, 8.5, 6.2, 8.5);
  ctx.quadraticCurveTo(8.5, 8.5, 8.5, 6.5);
  ctx.lineTo(8.5, 3.8);
  ctx.quadraticCurveTo(8.5, 2.3, 7.0, 2.0);
  ctx.lineTo(4.0, 1.5);
  ctx.quadraticCurveTo(2.8, 1.3, 2.1, 2.3);
  ctx.lineTo(1.2, 3.5);
  ctx.bezierCurveTo(-1.3, 2.3, -2.3, 1.3, -3.5, -1.2);
  ctx.lineTo(-2.3, -2.1);
  ctx.quadraticCurveTo(-1.3, -2.8, -1.5, -4.0);
  ctx.lineTo(-2.0, -7.0);
  ctx.quadraticCurveTo(-2.3, -8.5, -3.8, -8.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draw refined luxury Zalo CTA button tailored to minimal cosmetic surgery templates
 */
function drawLuxuryZaloCTA(
  ctx: CanvasRenderingContext2D,
  fullHotline: string,
  centerX: number,
  centerY: number,
  maxWidth: number,
  template: TemplateDefinition
) {
  if (!fullHotline) return;

  ctx.save();
  ctx.font = 'bold 25px Montserrat, "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'middle';
  const measuredW = ctx.measureText(fullHotline).width;
  const iconGap = 32;
  const ctaW = Math.min(maxWidth, Math.max(measuredW + iconGap + 72, 370));
  const ctaH = 60;
  const ctaX = centerX - ctaW / 2;
  const ctaY = centerY - ctaH / 2;

  const drawIconAndLabel = (iconBg: string, iconColor: string, textColor: string) => {
    const contentW = Math.min(ctaW - 38, measuredW + iconGap);
    const startX = centerX - contentW / 2;

    ctx.fillStyle = iconBg;
    ctx.beginPath();
    ctx.arc(startX + 12, centerY, 15, 0, Math.PI * 2);
    ctx.fill();
    drawVectorPhoneIcon(ctx, startX + 12, centerY, 9.5, iconColor);

    ctx.fillStyle = textColor;
    ctx.textAlign = 'left';
    ctx.fillText(fullHotline, startX + iconGap, centerY + 1, ctaW - 44 - iconGap);
  };

  if (
    template.id === 'minimal_luxe_gold' ||
    template.id === 'triptych_editorial_hero' ||
    template.id === 'quad_minimal_zalo'
  ) {
    const borderGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY + ctaH);
    borderGrad.addColorStop(0, '#B8860B');
    borderGrad.addColorStop(0.5, '#F9E79F');
    borderGrad.addColorStop(1, '#D4AF37');

    const fillGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY);
    fillGrad.addColorStop(0, '#141118');
    fillGrad.addColorStop(0.5, '#1F1B24');
    fillGrad.addColorStop(1, '#141118');

    ctx.shadowColor = 'rgba(212, 175, 55, 0.3)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(ctaX, ctaY, ctaW, ctaH, 10);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();

    drawIconAndLabel('rgba(212, 175, 55, 0.22)', '#F9E79F', '#F9E79F');
  } else if (
    template.id === 'minimal_silk_ivory' ||
    template.id === 'triptych_silk_ivory' ||
    template.id === 'quad_clinical_strip'
  ) {
    ctx.shadowColor = 'rgba(30, 24, 26, 0.25)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;

    const fillGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY);
    fillGrad.addColorStop(0, '#1E181A');
    fillGrad.addColorStop(0.5, '#2E2326');
    fillGrad.addColorStop(1, '#1E181A');

    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(ctaX, ctaY, ctaW, ctaH, 30);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#D8A39D';
    ctx.stroke();

    drawIconAndLabel('rgba(216, 163, 157, 0.22)', '#F2C6C2', '#FAF7F2');
  } else if (template.id === 'minimal_diagonal_prism') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 22;

    ctx.fillStyle = 'rgba(10, 12, 24, 0.86)';
    ctx.beginPath();
    ctx.roundRect(ctaX, ctaY, ctaW, ctaH, 30);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    const rimGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY);
    rimGrad.addColorStop(0, '#E2E8F0');
    rimGrad.addColorStop(0.5, '#F472B6');
    rimGrad.addColorStop(1, '#C084FC');
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = rimGrad;
    ctx.stroke();

    drawIconAndLabel('rgba(244, 114, 182, 0.26)', '#FBCFE8', '#FFFFFF');
  } else if (template.id === 'minimal_arch_editorial') {
    ctx.shadowColor = 'rgba(200, 157, 102, 0.35)';
    ctx.shadowBlur = 18;

    const goldGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY);
    goldGrad.addColorStop(0, '#B5844A');
    goldGrad.addColorStop(0.35, '#F3DFC1');
    goldGrad.addColorStop(0.65, '#DFBA88');
    goldGrad.addColorStop(1, '#A6783F');

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.roundRect(ctaX, ctaY, ctaW, ctaH, 30);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 248, 235, 0.65)';
    ctx.stroke();

    drawIconAndLabel('rgba(6, 18, 16, 0.14)', '#061210', '#061210');
  } else {
    const phoneGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY + ctaH);
    phoneGrad.addColorStop(0, '#E11D48');
    phoneGrad.addColorStop(1, '#BE123C');
    ctx.fillStyle = phoneGrad;
    ctx.shadowColor = 'rgba(225, 29, 72, 0.55)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.roundRect(ctaX, ctaY, ctaW, ctaH, 30);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.stroke();

    drawIconAndLabel('rgba(255, 255, 255, 0.2)', '#FFFFFF', '#FFFFFF');
  }

  ctx.restore();
}

/**
 * Shared Hospital Header renderer for full-branding templates (2, 3, or 4 slots)
 */
function drawStandardHospitalHeader(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  headerH: number,
  logoImg: HTMLImageElement | null,
  branding: BrandingData,
  template: TemplateDefinition
) {
  if (headerH <= 0) return;

  ctx.save();

  const goldGrad = ctx.createLinearGradient(0, 0, 0, headerH);
  goldGrad.addColorStop(0, 'rgba(5, 7, 13, 0.98)');
  goldGrad.addColorStop(1, 'rgba(15, 20, 32, 0.94)');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(0, 0, logicalW, headerH);

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = template.accentGold ? '#D4AF37' : template.primaryColor;
  ctx.beginPath();
  ctx.moveTo(0, headerH);
  ctx.lineTo(logicalW, headerH);
  ctx.stroke();

  const logoSize = 74;
  const logoX = 45;
  const logoY = (headerH - logoSize) / 2;

  if (logoImg) {
    const cx = logoX + logoSize / 2;
    const cy = logoY + logoSize / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, logoSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();

    const innerPad = logoSize * 0.14;
    const avail = logoSize - innerPad * 2;
    const imgAspect = logoImg.naturalWidth / (logoImg.naturalHeight || 1);
    let drawW = avail;
    let drawH = avail;
    if (imgAspect > 1) {
      drawH = avail / imgAspect;
    } else {
      drawW = avail * imgAspect;
    }
    ctx.drawImage(logoImg, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
    ctx.restore();

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = template.accentGold ? '#D4AF37' : template.primaryColor;
    ctx.beginPath();
    ctx.arc(cx, cy, logoSize / 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  let badgeRightEdge = logicalW - 45;
  const badgeText = (branding.trustBadge ?? '').trim();
  if (badgeText) {
    const bText = badgeText.toUpperCase();
    ctx.font = 'bold 12px Montserrat, sans-serif';
    const bW = ctx.measureText(bText).width + 30;
    const bH = 36;
    const bX = logicalW - bW - 45;
    const bY = headerH / 2 - bH / 2;
    badgeRightEdge = bX - 20;

    ctx.fillStyle = template.accentGold ? 'rgba(212, 175, 55, 0.15)' : 'rgba(236, 72, 153, 0.15)';
    ctx.strokeStyle = template.accentGold ? '#D4AF37' : template.primaryColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bX, bY, bW, bH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = template.accentGold ? '#F3E5AB' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bText, bX + bW / 2, headerH / 2);
  }

  const textStartX = logoImg ? logoX + logoSize + 24 : 45;
  const maxTextW = Math.max(240, badgeRightEdge - textStartX);
  const mainFont =
    template.fontHeading === 'serif'
      ? 'bold 27px "Playfair Display", Georgia, serif'
      : 'bold 26px Montserrat, "Plus Jakarta Sans", sans-serif';

  const cleanName = (branding.brandName ?? '').trim().toUpperCase();
  const dashSplit = cleanName.split(/\s+-\s+/);
  const primaryLine = dashSplit.length >= 2 ? dashSplit[0].trim() : cleanName;
  const secondaryRaw =
    dashSplit.length >= 2 ? dashSplit.slice(1).join(' - ').trim() : (branding.subTitle ?? '').trim();
  const secondaryLine = secondaryRaw.toUpperCase();
  const subColor = template.accentGold ? '#D4AF37' : template.secondaryColor;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (primaryLine && secondaryLine) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = mainFont;
    ctx.fillText(primaryLine, textStartX, headerH / 2 - 14, maxTextW);

    ctx.fillStyle = subColor;
    ctx.font = 'bold 16px Montserrat, "Plus Jakarta Sans", sans-serif';
    ctx.fillText(secondaryLine, textStartX, headerH / 2 + 18, maxTextW);
  } else if (primaryLine) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = mainFont;
    ctx.fillText(primaryLine, textStartX, headerH / 2, maxTextW);
  } else if (secondaryLine) {
    ctx.fillStyle = subColor;
    ctx.font = 'bold 16px Montserrat, "Plus Jakarta Sans", sans-serif';
    ctx.fillText(secondaryLine, textStartX, headerH / 2, maxTextW);
  }

  ctx.restore();
}

/**
 * Shared Footer renderer (handles both minimal-Zalo and full-branding footer)
 */
function drawStandardHospitalFooter(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  footerRect: RectBounds,
  fullHotline: string,
  branding: BrandingData,
  template: TemplateDefinition,
  isBanner: boolean,
  isMinimalConsult: boolean
) {
  ctx.save();
  const footerY = footerRect.y;
  const footerH = footerRect.height;
  const paddingX = 45;

  const footerGrad = ctx.createLinearGradient(0, footerY, 0, logicalH);
  footerGrad.addColorStop(0, 'rgba(8, 12, 22, 0.98)');
  footerGrad.addColorStop(1, 'rgba(3, 5, 12, 0.99)');
  ctx.fillStyle = footerGrad;
  ctx.fillRect(0, footerY, logicalW, footerH);

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = template.accentGold ? '#D4AF37' : template.primaryColor;
  ctx.beginPath();
  ctx.moveTo(0, footerY);
  ctx.lineTo(logicalW, footerY);
  ctx.stroke();

  if (isMinimalConsult) {
    drawLuxuryZaloCTA(ctx, fullHotline, logicalW / 2, footerY + footerH / 2, logicalW - paddingX * 2, template);
    ctx.restore();
    return;
  }

  const row1Y = footerY + (isBanner ? 30 : 38);
  const serviceAlign = branding.serviceAlign ?? 'left';
  const serviceX = getAlignedTextX(serviceAlign, logicalW, paddingX);
  ctx.textAlign = serviceAlign;
  ctx.textBaseline = 'middle';

  const rawService = (branding.serviceName ?? 'NÂNG MŨI CẤU TRÚC SURGIFORM S-LINE').toUpperCase();
  ctx.font = `bold 28px ${resolveFontFamily(branding.serviceFont, 'sans')}`;
  ctx.fillStyle = template.accentGold ? '#F9E79F' : template.primaryColor;
  ctx.fillText(rawService, serviceX, row1Y, logicalW - paddingX * 2);

  const row2Y = footerY + (isBanner ? 68 : 82);
  const fallbackSubtitle =
    branding.showDoctor !== false && branding.doctorName
      ? `👨‍⚕️ Bác sĩ thực hiện: ${branding.doctorName}${branding.doctorTitle ? ` · ${branding.doctorTitle}` : ''}`
      : '';
  const row2Text =
    branding.serviceSubtitle !== undefined ? branding.serviceSubtitle.trim() : fallbackSubtitle;

  if (row2Text) {
    const doctorAlign = branding.doctorAlign ?? 'left';
    const row2X = getAlignedTextX(doctorAlign, logicalW, paddingX);
    const chosenDocFont = branding.doctorFont ?? 'sans';
    ctx.textAlign = doctorAlign;
    ctx.font = `600 16px ${resolveFontFamily(chosenDocFont, 'sans')}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillText(row2Text, row2X, row2Y, logicalW - paddingX * 2);
  }

  const row3Y = footerY + (isBanner ? 116 : 142);
  ctx.textAlign = 'left';

  let phoneW = 0;
  if (fullHotline) {
    ctx.font = 'bold 26px Montserrat, sans-serif';
    const phoneMetrics = ctx.measureText(fullHotline);
    const iconGap = 30;
    phoneW = phoneMetrics.width + iconGap + 46;
    const phoneH = 56;

    const phoneGrad = ctx.createLinearGradient(paddingX, row3Y - phoneH / 2, paddingX + phoneW, row3Y + phoneH / 2);
    phoneGrad.addColorStop(0, '#E11D48');
    phoneGrad.addColorStop(1, '#BE123C');
    ctx.fillStyle = phoneGrad;
    ctx.shadowColor = 'rgba(225, 29, 72, 0.55)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(paddingX, row3Y - phoneH / 2, phoneW, phoneH, 28);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.arc(paddingX + 31, row3Y, 14, 0, Math.PI * 2);
    ctx.fill();
    drawVectorPhoneIcon(ctx, paddingX + 31, row3Y, 9, '#FFFFFF');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(fullHotline, paddingX + 23 + iconGap, row3Y + 1);
  }

  const hasExtra = (branding.showAddress && branding.address) || (branding.showSocial && (branding.fanpage || branding.website));
  if (hasExtra) {
    const extraX = phoneW > 0 ? paddingX + phoneW + 30 : paddingX;
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    if (branding.showAddress && branding.address) {
      ctx.fillText(`📍 ${branding.address}`, extraX, row3Y - 11);
    }
    if (branding.showSocial && (branding.fanpage || branding.website)) {
      const social = [branding.fanpage ? `FB: ${branding.fanpage}` : '', branding.website ? `Web: ${branding.website}` : '']
        .filter(Boolean)
        .join(' · ');
      ctx.fillText(`🌐 ${social}`, extraX, row3Y + 11);
    }
  } else {
    const promoLine = (branding.promoText ?? '⚡ TƯ VẤN 24/7 · NHẬN ƯU ĐÃI THÁNG NÀY').trim();
    if (promoLine) {
      ctx.textAlign = 'right';
      ctx.font = '600 16px Montserrat, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      const maxPromoW = Math.max(120, logicalW - paddingX * 2 - (phoneW > 0 ? phoneW + 24 : 0));
      ctx.fillText(promoLine, logicalW - paddingX, row3Y, maxPromoW);
    }
  }

  ctx.restore();
}

/**
 * Draws the geometric lotus + medical cross gold emblem seen in the reference clinic layout.
 */
function drawLotusMedicalEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scaleSize: number,
  strokeColor: string = '#C59A3D'
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = scaleSize / 40;
  ctx.scale(s, s);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Center upright lotus petal
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-11, -10, -9, -26, 0, -34);
  ctx.bezierCurveTo(9, -26, 11, -10, 0, 6);
  ctx.stroke();

  // Inner angled petals
  [-1, 1].forEach((dir) => {
    ctx.beginPath();
    ctx.moveTo(dir * 3, 7);
    ctx.bezierCurveTo(dir * 6, -12, dir * 16, -24, dir * 22, -26);
    ctx.bezierCurveTo(dir * 23, -12, dir * 16, 0, dir * 6, 8);
    ctx.stroke();

    // Outer open petals
    ctx.beginPath();
    ctx.moveTo(dir * 7, 9);
    ctx.bezierCurveTo(dir * 16, -3, dir * 28, -9, dir * 35, -8);
    ctx.bezierCurveTo(dir * 33, 5, dir * 22, 13, dir * 9, 13);
    ctx.stroke();

    // Lower base sepals
    ctx.beginPath();
    ctx.moveTo(dir * 8, 13);
    ctx.bezierCurveTo(dir * 18, 15, dir * 28, 13, dir * 33, 9);
    ctx.bezierCurveTo(dir * 28, 19, dir * 18, 22, dir * 8, 20);
    ctx.stroke();
  });

  // Clean medical cross nested beneath lotus base
  ctx.fillStyle = '#FAF6EC';
  ctx.beginPath();
  ctx.moveTo(-4, 12);
  ctx.lineTo(4, 12);
  ctx.lineTo(4, 19);
  ctx.lineTo(11, 19);
  ctx.lineTo(11, 27);
  ctx.lineTo(4, 27);
  ctx.lineTo(4, 34);
  ctx.lineTo(-4, 34);
  ctx.lineTo(-4, 27);
  ctx.lineTo(-11, 27);
  ctx.lineTo(-11, 19);
  ctx.lineTo(-4, 19);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws wrapped uppercase editorial heading inside maxWidth, returning lines rendered.
 */
function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        if (i + 1 < words.length) {
          current = `${current} ${words.slice(i + 1).join(' ')}`;
        }
        break;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Draws the Royal Navy & Cream Silk 1-Slot poster modeled on the user's luxury reference form.
 */
function drawRoyalNavySilkSinglePoster(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  ratio: FacebookRatio,
  logoImg: HTMLImageElement | null,
  media: CanvasMediaInput,
  adj: ImageAdjustments,
  branding: BrandingData,
  template: TemplateDefinition,
  fullHotline: string,
  slotHolePunchOnly: boolean
) {
  const layout = calculateMultiSlotBounds(template.id, ratio, logicalW, logicalH);
  const slotRect = layout.slotRects[0];
  const topShieldH = layout.headerRect.height;
  const botShieldH = layout.footerRect.height;
  const isBanner = ratio === '16:9' || ratio === '1.91:1';
  const isStory = ratio === '9:16';

  // 1. Stepped geometric double gold border (clipped cleanly outside center top & bottom shields)
  const outerPad = isBanner ? 22 : 30;
  const innerPad = isBanner ? 32 : 42;
  const notch = isBanner ? 18 : 24;

  const drawSteppedFrame = (inset: number, lineWidth: number, alpha: number) => {
    const x1 = inset;
    const y1 = inset;
    const x2 = logicalW - inset;
    const y2 = logicalH - inset;
    ctx.save();
    ctx.strokeStyle = alpha > 0.85 ? '#C89E44' : 'rgba(200, 158, 68, 0.58)';
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1 + notch, y1);
    ctx.lineTo(x2 - notch, y1);
    ctx.lineTo(x2 - notch, y1 + notch);
    ctx.lineTo(x2, y1 + notch);
    ctx.lineTo(x2, y2 - notch);
    ctx.lineTo(x2 - notch, y2 - notch);
    ctx.lineTo(x2 - notch, y2);
    ctx.lineTo(x1 + notch, y2);
    ctx.lineTo(x1 + notch, y2 - notch);
    ctx.lineTo(x1, y2 - notch);
    ctx.lineTo(x1, y1 + notch);
    ctx.lineTo(x1 + notch, y1 + notch);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  drawSteppedFrame(outerPad, 1.8, 0.95);
  drawSteppedFrame(innerPad, 1.1, 0.65);

  // 2. Top Center Chamfered Royal Navy Header Shield
  const topShieldTopW = Math.min(logicalW * (isBanner ? 0.5 : 0.62), 680);
  const topShieldBotW = topShieldTopW - topShieldH * 1.1;
  const cx = logicalW / 2;
  const goldTrimGrad = ctx.createLinearGradient(cx - topShieldTopW / 2, 0, cx + topShieldTopW / 2, topShieldH);
  goldTrimGrad.addColorStop(0, '#B08532');
  goldTrimGrad.addColorStop(0.5, '#F2DC94');
  goldTrimGrad.addColorStop(1, '#9E7426');

  ctx.save();
  ctx.shadowColor = 'rgba(6, 17, 34, 0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  const topShieldGrad = ctx.createLinearGradient(0, 0, 0, topShieldH);
  topShieldGrad.addColorStop(0, '#091B34');
  topShieldGrad.addColorStop(1, '#132F55');
  ctx.fillStyle = topShieldGrad;
  ctx.beginPath();
  ctx.moveTo(cx - topShieldTopW / 2, 0);
  ctx.lineTo(cx + topShieldTopW / 2, 0);
  ctx.lineTo(cx + topShieldBotW / 2, topShieldH);
  ctx.lineTo(cx - topShieldBotW / 2, topShieldH);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = goldTrimGrad;
  ctx.stroke();
  ctx.restore();

  // Header brand + logo inside top shield
  const hdrLogoR = isBanner ? 21 : 27;
  const brandTitle = (branding.brandName ?? 'TƯ VẤN THẨM MỸ').trim().toUpperCase();
  const brandSub = (branding.subTitle ?? 'CHUẨN Y KHOA').trim().toUpperCase();
  const maxHdrTextW = Math.max(200, topShieldBotW - hdrLogoR * 2 - 58);

  ctx.save();
  const logoCenterX = cx - topShieldBotW / 2 + 34 + hdrLogoR;
  const logoCenterY = topShieldH / 2 - 2;
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, hdrLogoR, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    const innerPadL = hdrLogoR * 0.22;
    const availL = hdrLogoR * 2 - innerPadL * 2;
    const imgAspect = logoImg.naturalWidth / (logoImg.naturalHeight || 1);
    const dw = imgAspect > 1 ? availL : availL * imgAspect;
    const dh = imgAspect > 1 ? availL / imgAspect : availL;
    ctx.drawImage(logoImg, logoCenterX - dw / 2, logoCenterY - dh / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = '#DFBC66';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, hdrLogoR, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawLotusMedicalEmblem(ctx, logoCenterX, logoCenterY, hdrLogoR * 1.15, '#DFBC66');
  }

  const hdrTextX = logoCenterX + hdrLogoR + 14;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (brandTitle && brandSub) {
    ctx.fillStyle = '#E8CA7A';
    ctx.font = `bold ${isBanner ? 18 : 22}px ${resolveFontFamily(template.fontHeading, 'serif')}`;
    ctx.fillText(brandTitle, hdrTextX, logoCenterY - (isBanner ? 9 : 11), maxHdrTextW);

    ctx.fillStyle = '#F7F1E3';
    ctx.font = `600 ${isBanner ? 12 : 14}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(brandSub, hdrTextX, logoCenterY + (isBanner ? 11 : 13), maxHdrTextW);
  } else if (brandTitle) {
    ctx.fillStyle = '#E8CA7A';
    ctx.font = `bold ${isBanner ? 20 : 24}px ${resolveFontFamily(template.fontHeading, 'serif')}`;
    ctx.fillText(brandTitle, hdrTextX, logoCenterY, maxHdrTextW);
  }
  ctx.restore();

  // 3. Editorial Typography Block (Cream Sanctuary Zone)
  const stripLuxuryEmoji = (val: string) =>
    val.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]+/gu, '').replace(/\s{2,}/g, ' ').trim();

  const serviceFont = branding.serviceFont ?? 'serif';
  const serviceAlign = branding.serviceAlign ?? 'center';
  const doctorFont = branding.doctorFont ?? 'serif';
  const doctorAlign = branding.doctorAlign ?? 'center';

  const fallbackSub =
    branding.showDoctor !== false && branding.doctorName
      ? `Bác sĩ thực hiện: ${branding.doctorName}${branding.doctorTitle ? ` · ${branding.doctorTitle}` : ''}`
      : 'NƠI SỰ AN TOÀN GẶP GỠ VẺ ĐẸP TỰ NHIÊN';
  const subtitleRaw = stripLuxuryEmoji(
    branding.serviceSubtitle !== undefined ? branding.serviceSubtitle.trim() : fallbackSub
  );
  const serviceRaw = stripLuxuryEmoji((branding.serviceName ?? 'HÀNH TRÌNH CHĂM SÓC SẮC ĐẸP').trim()).toUpperCase();
  const trustRaw = stripLuxuryEmoji((branding.trustBadge ?? '').trim()).toUpperCase();

  ctx.save();
  if (isBanner) {
    // Left column editorial stack
    const colLeft = innerPad + 36;
    const colRight = slotRect.x - 32;
    const colW = Math.max(240, colRight - colLeft);
    const colCenterX = colLeft + colW / 2;
    const colMidY = topShieldH + (logicalH - topShieldH - botShieldH) / 2;

    const lotusSize = ratio === '1.91:1' ? 28 : 38;
    drawLotusMedicalEmblem(ctx, colCenterX, colMidY - (ratio === '1.91:1' ? 112 : 172), lotusSize, '#C59A3D');

    const getColX = (align: 'left' | 'center' | 'right') =>
      align === 'left' ? colLeft : align === 'right' ? colRight : colCenterX;

    if (subtitleRaw) {
      ctx.textAlign = doctorAlign;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#9D7525';
      ctx.font = `italic 600 ${ratio === '1.91:1' ? 15 : 20}px ${resolveFontFamily(doctorFont, 'serif')}`;
      ctx.fillText(subtitleRaw, getColX(doctorAlign), colMidY - (ratio === '1.91:1' ? 52 : 78), colW);
    }

    const headSize = ratio === '1.91:1' ? 27 : 38;
    ctx.font = `bold ${headSize}px ${resolveFontFamily(serviceFont, 'serif')}`;
    ctx.textAlign = serviceAlign;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0B213E';
    const lines = wrapTextLines(ctx, serviceRaw, colW, 2);
    const lineGap = headSize + 10;
    const startHeadY = colMidY - ((lines.length - 1) * lineGap) / 2 + 8;
    lines.forEach((line, idx) => {
      ctx.fillText(line, getColX(serviceAlign), startHeadY + idx * lineGap, colW);
    });

    if (trustRaw) {
      const trustY = startHeadY + lines.length * lineGap + (ratio === '1.91:1' ? 14 : 26);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9E7628';
      ctx.font = `bold ${ratio === '1.91:1' ? 14 : 17}px ${resolveFontFamily('serif', 'serif')}`;
      ctx.fillText(`✦ ${trustRaw} ✦`, colCenterX, trustY, colW);
    }
  } else {
    // Portrait / Square / Story stacked editorial header above centered frame
    const edLeft = innerPad + 54;
    const edRight = logicalW - innerPad - 54;
    const edMaxW = edRight - edLeft;
    const getEdX = (align: 'left' | 'center' | 'right') =>
      align === 'left' ? edLeft : align === 'right' ? edRight : cx;

    const lotusSize = isStory ? 40 : ratio === '4:5' ? 34 : 27;
    const lotusY = topShieldH + (isStory ? 60 : ratio === '4:5' ? 48 : 38);
    drawLotusMedicalEmblem(ctx, cx, lotusY, lotusSize, '#C59A3D');

    const lotusBottom = lotusY + lotusSize * 0.85;
    const edTextTop = lotusBottom + (isStory ? 34 : ratio === '4:5' ? 26 : 19);
    if (subtitleRaw) {
      ctx.textAlign = doctorAlign;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#9D7525';
      ctx.font = `italic 600 ${isStory ? 22 : ratio === '4:5' ? 18 : 16}px ${resolveFontFamily(doctorFont, 'serif')}`;
      ctx.fillText(subtitleRaw, getEdX(doctorAlign), edTextTop, edMaxW);
    }

    const headSize = isStory ? 40 : ratio === '4:5' ? 35 : 29;
    ctx.font = `bold ${headSize}px ${resolveFontFamily(serviceFont, 'serif')}`;
    ctx.textAlign = serviceAlign;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0B213E';
    const lines = wrapTextLines(ctx, serviceRaw, edMaxW, 2);
    const lineGap = headSize + 9;
    const headBaseY = edTextTop + (subtitleRaw ? (isStory ? 44 : ratio === '4:5' ? 36 : 29) : 8);
    lines.forEach((line, idx) => {
      ctx.fillText(line, getEdX(serviceAlign), headBaseY + idx * lineGap, edMaxW);
    });

    if (trustRaw) {
      const trustY = headBaseY + lines.length * lineGap + (isStory ? 18 : 11);
      if (trustY < slotRect.y - 18) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#A67C2E';
        ctx.font = `bold ${isStory ? 19 : 15}px ${resolveFontFamily('serif', 'serif')}`;
        ctx.fillText(`✦  ${trustRaw}  ✦`, cx, trustY, edMaxW);
      }
    }
  }
  ctx.restore();

  // 4. Hero Single Media Showcase Frame (Khung 1)
  const cardRadius = 18;
  ctx.save();
  ctx.shadowColor = 'rgba(9, 25, 48, 0.28)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#FAF6EC';
  ctx.beginPath();
  ctx.roundRect(slotRect.x - 6, slotRect.y - 6, slotRect.width + 12, slotRect.height + 12, cardRadius + 5);
  ctx.fill();
  ctx.restore();

  // Clipped photo/video media (supports hole-punching for WebCodecs fast video export)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(slotRect.x, slotRect.y, slotRect.width, slotRect.height, cardRadius);
  ctx.clip();
  drawTransformedMedia(ctx, media, slotRect, adj, slotHolePunchOnly);
  ctx.restore();

  // Brushed Gold Double Rim around Single Frame
  ctx.save();
  const frameGrad = ctx.createLinearGradient(
    slotRect.x,
    slotRect.y,
    slotRect.x + slotRect.width,
    slotRect.y + slotRect.height
  );
  frameGrad.addColorStop(0, '#A87D2A');
  frameGrad.addColorStop(0.4, '#F4DF9B');
  frameGrad.addColorStop(0.75, '#C89E44');
  frameGrad.addColorStop(1, '#8E661D');
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(slotRect.x, slotRect.y, slotRect.width, slotRect.height, cardRadius);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(200, 158, 68, 0.48)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(slotRect.x - 6, slotRect.y - 6, slotRect.width + 12, slotRect.height + 12, cardRadius + 5);
  ctx.stroke();
  ctx.restore();

  // Optional user label on the single frame (only shown when non-empty)
  const singleLabel = (branding.singleLabel ?? '').trim();
  if (singleLabel) {
    drawStylizedBadge(
      ctx,
      singleLabel.toUpperCase(),
      slotRect.x + slotRect.width / 2,
      slotRect.y + 38,
      true,
      template,
      slotRect.width - 36
    );
  }

  // 5. Bottom Center Chamfered Royal Navy Hotline / Zalo Shield
  const botShieldBotW = Math.min(logicalW * (isBanner ? 0.52 : 0.64), 700);
  const botShieldTopW = botShieldBotW - botShieldH * 1.1;
  const botTopY = logicalH - botShieldH;

  ctx.save();
  ctx.shadowColor = 'rgba(6, 17, 34, 0.4)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = -4;
  const botGrad = ctx.createLinearGradient(0, botTopY, 0, logicalH);
  botGrad.addColorStop(0, '#132F55');
  botGrad.addColorStop(1, '#08182E');
  ctx.fillStyle = botGrad;
  ctx.beginPath();
  ctx.moveTo(cx - botShieldTopW / 2, botTopY);
  ctx.lineTo(cx + botShieldTopW / 2, botTopY);
  ctx.lineTo(cx + botShieldBotW / 2, logicalH);
  ctx.lineTo(cx - botShieldBotW / 2, logicalH);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = goldTrimGrad;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  const maxBotTextW = Math.max(200, botShieldTopW - 44);
  const botSubText = stripLuxuryEmoji(
    branding.showAddress && branding.address.trim()
      ? branding.address.trim()
      : (branding.promoText ?? 'Đà Nẵng & Các Khu Vực Lân Cận').trim()
  );
  const hotlineText = fullHotline || 'HOTLINE / ZALO: 0327.168.817';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (botSubText) {
    ctx.fillStyle = '#F2D587';
    ctx.font = `bold ${isBanner ? 19 : 23}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(hotlineText, cx, botTopY + botShieldH * 0.38, maxBotTextW);

    ctx.fillStyle = '#F5EFE2';
    ctx.font = `500 ${isBanner ? 14 : 16}px ${resolveFontFamily('serif', 'serif')}`;
    ctx.fillText(botSubText, cx, botTopY + botShieldH * 0.69, maxBotTextW);
  } else {
    ctx.fillStyle = '#F2D587';
    ctx.font = `bold ${isBanner ? 21 : 25}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(hotlineText, cx, botTopY + botShieldH * 0.52, maxBotTextW);
  }
  ctx.restore();
}

/**
 * Draws the 2-slot Royal Navy & Cream Silk poster modeled on the luxury reference form (Before & After).
 */
function drawRoyalNavySilkDualPoster(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  ratio: FacebookRatio,
  logoImg: HTMLImageElement | null,
  beforeMedia: CanvasMediaInput,
  afterMedia: CanvasMediaInput,
  beforeAdj: ImageAdjustments,
  afterAdj: ImageAdjustments,
  branding: BrandingData,
  template: TemplateDefinition,
  fullHotline: string,
  slotHolePunchOnly: boolean
) {
  const layout = calculateMultiSlotBounds(template.id, ratio, logicalW, logicalH);
  const slot1 = layout.slotRects[0];
  const slot2 = layout.slotRects[1];
  const topShieldH = layout.headerRect.height;
  const botShieldH = layout.footerRect.height;
  const isBanner = ratio === '16:9' || ratio === '1.91:1';
  const isStory = ratio === '9:16';

  // 1. Stepped geometric double gold border
  const outerPad = isBanner ? 22 : 30;
  const innerPad = isBanner ? 32 : 42;
  const notch = isBanner ? 18 : 24;

  const drawSteppedFrame = (inset: number, lineWidth: number, alpha: number) => {
    const x1 = inset;
    const y1 = inset;
    const x2 = logicalW - inset;
    const y2 = logicalH - inset;
    ctx.save();
    ctx.strokeStyle = alpha > 0.85 ? '#C89E44' : 'rgba(200, 158, 68, 0.58)';
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1 + notch, y1);
    ctx.lineTo(x2 - notch, y1);
    ctx.lineTo(x2 - notch, y1 + notch);
    ctx.lineTo(x2, y1 + notch);
    ctx.lineTo(x2, y2 - notch);
    ctx.lineTo(x2 - notch, y2 - notch);
    ctx.lineTo(x2 - notch, y2);
    ctx.lineTo(x1 + notch, y2);
    ctx.lineTo(x1 + notch, y2 - notch);
    ctx.lineTo(x1, y2 - notch);
    ctx.lineTo(x1, y1 + notch);
    ctx.lineTo(x1 + notch, y1 + notch);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  drawSteppedFrame(outerPad, 1.8, 0.95);
  drawSteppedFrame(innerPad, 1.1, 0.65);

  // 2. Top Center Chamfered Royal Navy Header Shield
  const topShieldTopW = Math.min(logicalW * (isBanner ? 0.5 : 0.62), 680);
  const topShieldBotW = topShieldTopW - topShieldH * 1.1;
  const cx = logicalW / 2;
  const goldTrimGrad = ctx.createLinearGradient(cx - topShieldTopW / 2, 0, cx + topShieldTopW / 2, topShieldH);
  goldTrimGrad.addColorStop(0, '#B08532');
  goldTrimGrad.addColorStop(0.5, '#F2DC94');
  goldTrimGrad.addColorStop(1, '#9E7426');

  ctx.save();
  ctx.shadowColor = 'rgba(6, 17, 34, 0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  const topShieldGrad = ctx.createLinearGradient(0, 0, 0, topShieldH);
  topShieldGrad.addColorStop(0, '#091B34');
  topShieldGrad.addColorStop(1, '#132F55');
  ctx.fillStyle = topShieldGrad;
  ctx.beginPath();
  ctx.moveTo(cx - topShieldTopW / 2, 0);
  ctx.lineTo(cx + topShieldTopW / 2, 0);
  ctx.lineTo(cx + topShieldBotW / 2, topShieldH);
  ctx.lineTo(cx - topShieldBotW / 2, topShieldH);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = goldTrimGrad;
  ctx.stroke();
  ctx.restore();

  // Header brand + logo inside top shield
  const hdrLogoR = isBanner ? 21 : 27;
  const brandTitle = (branding.brandName ?? 'TƯ VẤN THẨM MỸ').trim().toUpperCase();
  const brandSub = (branding.subTitle ?? 'CHUẨN Y KHOA').trim().toUpperCase();
  const maxHdrTextW = Math.max(200, topShieldBotW - hdrLogoR * 2 - 58);

  ctx.save();
  const logoCenterX = cx - topShieldBotW / 2 + 34 + hdrLogoR;
  const logoCenterY = topShieldH / 2 - 2;
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, hdrLogoR, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    const innerPadL = hdrLogoR * 0.22;
    const availL = hdrLogoR * 2 - innerPadL * 2;
    const imgAspect = logoImg.naturalWidth / (logoImg.naturalHeight || 1);
    const dw = imgAspect > 1 ? availL : availL * imgAspect;
    const dh = imgAspect > 1 ? availL / imgAspect : availL;
    ctx.drawImage(logoImg, logoCenterX - dw / 2, logoCenterY - dh / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = '#DFBC66';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, hdrLogoR, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawLotusMedicalEmblem(ctx, logoCenterX, logoCenterY, hdrLogoR * 1.15, '#DFBC66');
  }

  const hdrTextX = logoCenterX + hdrLogoR + 14;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (brandTitle && brandSub) {
    ctx.fillStyle = '#E8CA7A';
    ctx.font = `bold ${isBanner ? 18 : 22}px ${resolveFontFamily(template.fontHeading, 'serif')}`;
    ctx.fillText(brandTitle, hdrTextX, logoCenterY - (isBanner ? 9 : 11), maxHdrTextW);

    ctx.fillStyle = '#F7F1E3';
    ctx.font = `600 ${isBanner ? 12 : 14}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(brandSub, hdrTextX, logoCenterY + (isBanner ? 11 : 13), maxHdrTextW);
  } else if (brandTitle) {
    ctx.fillStyle = '#E8CA7A';
    ctx.font = `bold ${isBanner ? 20 : 24}px ${resolveFontFamily(template.fontHeading, 'serif')}`;
    ctx.fillText(brandTitle, hdrTextX, logoCenterY, maxHdrTextW);
  }
  ctx.restore();

  // 3. Render Two Media Slots (Khung 1 - Trước & Khung 2 - Sau) with Gold Rims and Labels
  const renderSingleMediaSlot = (
    rect: RectBounds,
    media: CanvasMediaInput,
    adj: ImageAdjustments,
    label: string
  ) => {
    const cardRadius = 16;
    ctx.save();
    ctx.shadowColor = 'rgba(9, 25, 48, 0.28)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#FAF6EC';
    ctx.beginPath();
    ctx.roundRect(rect.x - 5, rect.y - 5, rect.width + 10, rect.height + 10, cardRadius + 4);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
    ctx.clip();
    drawTransformedMedia(ctx, media, rect, adj, slotHolePunchOnly);
    ctx.restore();

    ctx.save();
    const frameGrad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height);
    frameGrad.addColorStop(0, '#A87D2A');
    frameGrad.addColorStop(0.4, '#F4DF9B');
    frameGrad.addColorStop(0.75, '#C89E44');
    frameGrad.addColorStop(1, '#8E661D');
    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(200, 158, 68, 0.48)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(rect.x - 5, rect.y - 5, rect.width + 10, rect.height + 10, cardRadius + 4);
    ctx.stroke();
    ctx.restore();

    if (label.trim()) {
      drawStylizedBadge(ctx, label.toUpperCase(), rect.x + rect.width / 2, rect.y + 32, true, template, rect.width - 28);
    }
  };

  renderSingleMediaSlot(slot1, beforeMedia, beforeAdj, branding.beforeLabel || 'TRƯỚC PHẪU THUẬT');
  renderSingleMediaSlot(slot2, afterMedia, afterAdj, branding.afterLabel || 'SAU PHẪU THUẬT');

  const vsText = (branding.vsLabel ?? 'VS').trim();
  if (vsText) {
    const vsX = (slot1.x + slot1.width + slot2.x) / 2;
    const vsY = (slot1.y + slot1.height + slot2.y) / 2;
    ctx.save();
    ctx.fillStyle = '#0B213E';
    ctx.beginPath();
    ctx.arc(vsX, vsY, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#F3E5AB';
    ctx.font = 'bold 14px Montserrat, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(vsText, vsX, vsY);
    ctx.restore();
  }

  // 4. Bottom Center Chamfered Royal Navy Hotline / Zalo Shield
  const botShieldBotW = Math.min(logicalW * (isBanner ? 0.52 : 0.64), 700);
  const botShieldTopW = botShieldBotW - botShieldH * 1.1;
  const botTopY = logicalH - botShieldH;

  ctx.save();
  ctx.shadowColor = 'rgba(6, 17, 34, 0.4)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = -4;
  const botGrad = ctx.createLinearGradient(0, botTopY, 0, logicalH);
  botGrad.addColorStop(0, '#132F55');
  botGrad.addColorStop(1, '#08182E');
  ctx.fillStyle = botGrad;
  ctx.beginPath();
  ctx.moveTo(cx - botShieldTopW / 2, botTopY);
  ctx.lineTo(cx + botShieldTopW / 2, botTopY);
  ctx.lineTo(cx + botShieldBotW / 2, logicalH);
  ctx.lineTo(cx - botShieldBotW / 2, logicalH);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = goldTrimGrad;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  const maxBotTextW = Math.max(200, botShieldTopW - 44);
  const botSubText = stripLuxuryEmoji(
    branding.showAddress && branding.address.trim()
      ? branding.address.trim()
      : (branding.promoText ?? 'Đà Nẵng & Các Khu Vực Lân Cận').trim()
  );
  const hotlineText = fullHotline || 'HOTLINE / ZALO: 0327.168.817';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (botSubText) {
    ctx.fillStyle = '#F2D587';
    ctx.font = `bold ${isBanner ? 19 : 23}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(hotlineText, cx, botTopY + botShieldH * 0.38, maxBotTextW);

    ctx.fillStyle = '#F5EFE2';
    ctx.font = `500 ${isBanner ? 14 : 16}px ${resolveFontFamily('serif', 'serif')}`;
    ctx.fillText(botSubText, cx, botTopY + botShieldH * 0.69, maxBotTextW);
  } else {
    ctx.fillStyle = '#F2D587';
    ctx.font = `bold ${isBanner ? 21 : 25}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(hotlineText, cx, botTopY + botShieldH * 0.52, maxBotTextW);
  }
  ctx.restore();
}

function drawRoyalNavySilkMultiPoster(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  ratio: FacebookRatio,
  logoImg: HTMLImageElement | null,
  mediaList: CanvasMediaInput[],
  adjList: ImageAdjustments[],
  slotLabels: string[],
  vsText: string,
  branding: BrandingData,
  template: TemplateDefinition,
  fullHotline: string,
  slotHolePunchOnly: boolean
) {
  const layout = calculateMultiSlotBounds(template.id, ratio, logicalW, logicalH);
  const topShieldH = layout.headerRect.height;
  const botShieldH = layout.footerRect.height;
  const isBanner = ratio === '16:9' || ratio === '1.91:1';

  const navyGrad = ctx.createLinearGradient(0, 0, logicalW, logicalH);
  navyGrad.addColorStop(0, '#0E2646');
  navyGrad.addColorStop(0.5, '#0B213E');
  navyGrad.addColorStop(1, '#071529');
  ctx.fillStyle = navyGrad;
  ctx.fillRect(0, 0, logicalW, logicalH);

  const radialGlow = ctx.createRadialGradient(
    logicalW / 2,
    logicalH / 2,
    50,
    logicalW / 2,
    logicalH / 2,
    Math.max(logicalW, logicalH) * 0.65
  );
  radialGlow.addColorStop(0, 'rgba(250, 246, 236, 0.12)');
  radialGlow.addColorStop(0.5, 'rgba(11, 33, 62, 0.05)');
  radialGlow.addColorStop(1, 'rgba(7, 21, 41, 0)');
  ctx.fillStyle = radialGlow;
  ctx.fillRect(0, 0, logicalW, logicalH);

  const outerPad = isBanner ? 22 : 30;
  const innerPad = isBanner ? 32 : 42;
  const notch = isBanner ? 18 : 24;

  const drawSteppedFrame = (inset: number, lineWidth: number, alpha: number) => {
    const x1 = inset;
    const y1 = inset;
    const x2 = logicalW - inset;
    const y2 = logicalH - inset;
    ctx.save();
    ctx.strokeStyle = alpha > 0.85 ? '#C89E44' : 'rgba(200, 158, 68, 0.58)';
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1 + notch, y1);
    ctx.lineTo(x2 - notch, y1);
    ctx.lineTo(x2 - notch, y1 + notch);
    ctx.lineTo(x2, y1 + notch);
    ctx.lineTo(x2, y2 - notch);
    ctx.lineTo(x2 - notch, y2 - notch);
    ctx.lineTo(x2 - notch, y2);
    ctx.lineTo(x1 + notch, y2);
    ctx.lineTo(x1 + notch, y2 - notch);
    ctx.lineTo(x1, y2 - notch);
    ctx.lineTo(x1, y1 + notch);
    ctx.lineTo(x1 + notch, y1 + notch);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  drawSteppedFrame(outerPad, 1.8, 0.95);
  drawSteppedFrame(innerPad, 1.1, 0.65);

  const topShieldTopW = Math.min(logicalW * (isBanner ? 0.5 : 0.62), 680);
  const topShieldBotW = topShieldTopW - topShieldH * 1.1;
  const cx = logicalW / 2;
  const goldTrimGrad = ctx.createLinearGradient(cx - topShieldTopW / 2, 0, cx + topShieldTopW / 2, topShieldH);
  goldTrimGrad.addColorStop(0, '#B08532');
  goldTrimGrad.addColorStop(0.5, '#F2DC94');
  goldTrimGrad.addColorStop(1, '#9E7426');

  ctx.save();
  ctx.shadowColor = 'rgba(6, 17, 34, 0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  const topShieldGrad = ctx.createLinearGradient(0, 0, 0, topShieldH);
  topShieldGrad.addColorStop(0, '#091B34');
  topShieldGrad.addColorStop(1, '#132F55');
  ctx.fillStyle = topShieldGrad;
  ctx.beginPath();
  ctx.moveTo(cx - topShieldTopW / 2, 0);
  ctx.lineTo(cx + topShieldTopW / 2, 0);
  ctx.lineTo(cx + topShieldBotW / 2, topShieldH);
  ctx.lineTo(cx - topShieldBotW / 2, topShieldH);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = goldTrimGrad;
  ctx.stroke();
  ctx.restore();

  const hdrLogoR = isBanner ? 21 : 27;
  const brandTitle = (branding.brandName ?? 'TƯ VẤN THẨM MỸ').trim().toUpperCase();
  const brandSub = (branding.subTitle ?? 'CHUẨN Y KHOA ĐÀ NẴNG').trim().toUpperCase();
  const maxHdrTextW = Math.max(200, topShieldBotW - hdrLogoR * 2 - 58);

  ctx.save();
  const logoCenterX = cx - topShieldBotW / 2 + 34 + hdrLogoR;
  const logoCenterY = topShieldH / 2 - 2;
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, hdrLogoR, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    const innerPadL = hdrLogoR * 0.22;
    const availL = hdrLogoR * 2 - innerPadL * 2;
    const imgAspect = logoImg.naturalWidth / (logoImg.naturalHeight || 1);
    const dw = imgAspect > 1 ? availL : availL * imgAspect;
    const dh = imgAspect > 1 ? availL / imgAspect : availL;
    ctx.drawImage(logoImg, logoCenterX - dw / 2, logoCenterY - dh / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = '#DFBC66';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, hdrLogoR, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawLotusMedicalEmblem(ctx, logoCenterX, logoCenterY, hdrLogoR * 1.15, '#DFBC66');
  }

  const hdrTextX = logoCenterX + hdrLogoR + 14;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (brandTitle && brandSub) {
    ctx.fillStyle = '#E8CA7A';
    ctx.font = `bold ${isBanner ? 18 : 22}px ${resolveFontFamily(template.fontHeading, 'sans')}`;
    ctx.fillText(brandTitle, hdrTextX, logoCenterY - (isBanner ? 9 : 11), maxHdrTextW);

    ctx.fillStyle = '#F7F1E3';
    ctx.font = `600 ${isBanner ? 12 : 14}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(brandSub, hdrTextX, logoCenterY + (isBanner ? 11 : 13), maxHdrTextW);
  } else if (brandTitle) {
    ctx.fillStyle = '#E8CA7A';
    ctx.font = `bold ${isBanner ? 20 : 24}px ${resolveFontFamily(template.fontHeading, 'sans')}`;
    ctx.fillText(brandTitle, hdrTextX, logoCenterY, maxHdrTextW);
  }
  ctx.restore();

  layout.slotRects.forEach((rect, idx) => {
    const media = mediaList[idx];
    const adj = adjList[idx];
    const label = slotLabels[idx] || `Khung ${idx + 1}`;
    const cardRadius = 14;

    ctx.save();
    ctx.shadowColor = 'rgba(9, 25, 48, 0.35)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#FAF6EC';
    ctx.beginPath();
    ctx.roundRect(rect.x - 4, rect.y - 4, rect.width + 8, rect.height + 8, cardRadius + 3);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
    ctx.clip();
    drawTransformedMedia(ctx, media, rect, adj, slotHolePunchOnly);
    ctx.restore();

    ctx.save();
    const frameGrad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height);
    frameGrad.addColorStop(0, '#A87D2A');
    frameGrad.addColorStop(0.4, '#F4DF9B');
    frameGrad.addColorStop(0.75, '#C89E44');
    frameGrad.addColorStop(1, '#8E661D');
    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
    ctx.stroke();
    ctx.restore();

    if (label.trim()) {
      drawStylizedBadge(ctx, label.toUpperCase(), rect.x + rect.width / 2, rect.y + 26, idx > 0, template, rect.width - 20);
    }
  });

  if (layout.slotRects.length === 4 && vsText) {
    const topLeft = layout.slotRects[0];
    const botRight = layout.slotRects[3];
    const centerX = (topLeft.x + topLeft.width + botRight.x) / 2;
    const centerY = (topLeft.y + topLeft.height + botRight.y) / 2;
    drawDiamondVsMedallion(ctx, vsText, centerX, centerY, '#0B213E', '#D4AF37', '#F9E79F', 20);
  }

  const botShieldBotW = Math.min(logicalW * (isBanner ? 0.52 : 0.64), 700);
  const botShieldTopW = botShieldBotW - botShieldH * 1.1;
  const botTopY = logicalH - botShieldH;

  ctx.save();
  ctx.shadowColor = 'rgba(6, 17, 34, 0.4)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = -4;
  const botGrad = ctx.createLinearGradient(0, botTopY, 0, logicalH);
  botGrad.addColorStop(0, '#132F55');
  botGrad.addColorStop(1, '#08182E');
  ctx.fillStyle = botGrad;
  ctx.beginPath();
  ctx.moveTo(cx - botShieldTopW / 2, botTopY);
  ctx.lineTo(cx + botShieldTopW / 2, botTopY);
  ctx.lineTo(cx + botShieldBotW / 2, logicalH);
  ctx.lineTo(cx - botShieldBotW / 2, logicalH);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = goldTrimGrad;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  const maxBotTextW = Math.max(200, botShieldTopW - 44);
  const botSubText = stripLuxuryEmoji(
    branding.showAddress && branding.address.trim()
      ? branding.address.trim()
      : (branding.promoText ?? 'Đà Nẵng & Các Khu Vực Lân Cận').trim()
  );
  const hotlineText = fullHotline || 'HOTLINE / ZALO: 0327.168.817';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (botSubText) {
    ctx.fillStyle = '#F2D587';
    ctx.font = `bold ${isBanner ? 19 : 23}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(hotlineText, cx, botTopY + botShieldH * 0.38, maxBotTextW);

    ctx.fillStyle = '#F5EFE2';
    ctx.font = `500 ${isBanner ? 14 : 16}px ${resolveFontFamily('sans', 'sans')}`;
    ctx.fillText(botSubText, cx, botTopY + botShieldH * 0.69, maxBotTextW);
  } else {
    ctx.fillStyle = '#F2D587';
    ctx.font = `bold ${isBanner ? 21 : 25}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(hotlineText, cx, botTopY + botShieldH * 0.52, maxBotTextW);
  }
  ctx.restore();
}

/**
 * Draws the exact reference original Đà Nẵng poster with 2 editable photo/video slots in the center.
 */
function drawRoyalNavySilkExactPoster(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  ratio: FacebookRatio,
  logoImg: HTMLImageElement | null,
  beforeMedia: CanvasMediaInput,
  afterMedia: CanvasMediaInput,
  beforeAdj: ImageAdjustments,
  afterAdj: ImageAdjustments,
  branding: BrandingData,
  template: TemplateDefinition,
  fullHotline: string,
  slotHolePunchOnly: boolean
) {
  const layout = calculateMultiSlotBounds(template.id, ratio, logicalW, logicalH);
  const slot1 = layout.slotRects[0];
  const slot2 = layout.slotRects[1];
  const topShieldH = layout.headerRect.height;
  const botShieldH = layout.footerRect.height;
  const isBanner = ratio === '16:9' || ratio === '1.91:1';
  const isStory = ratio === '9:16';

  // 1. Rich Royal Navy Background with Center Silk Glow
  const navyGrad = ctx.createLinearGradient(0, 0, logicalW, logicalH);
  navyGrad.addColorStop(0, '#0E2646');
  navyGrad.addColorStop(0.5, '#0B213E');
  navyGrad.addColorStop(1, '#071529');
  ctx.fillStyle = navyGrad;
  ctx.fillRect(0, 0, logicalW, logicalH);

  const radialGlow = ctx.createRadialGradient(
    logicalW / 2,
    logicalH / 2,
    50,
    logicalW / 2,
    logicalH / 2,
    Math.max(logicalW, logicalH) * 0.65
  );
  radialGlow.addColorStop(0, 'rgba(250, 246, 236, 0.12)');
  radialGlow.addColorStop(0.5, 'rgba(11, 33, 62, 0.05)');
  radialGlow.addColorStop(1, 'rgba(7, 21, 41, 0)');
  ctx.fillStyle = radialGlow;
  ctx.fillRect(0, 0, logicalW, logicalH);

  // 2. Stepped geometric double gold border
  const outerPad = isBanner ? 22 : 30;
  const innerPad = isBanner ? 32 : 42;
  const notch = isBanner ? 18 : 24;

  const drawSteppedFrame = (inset: number, lineWidth: number, alpha: number) => {
    const x1 = inset;
    const y1 = inset;
    const x2 = logicalW - inset;
    const y2 = logicalH - inset;
    ctx.save();
    ctx.strokeStyle = alpha > 0.85 ? '#C89E44' : 'rgba(200, 158, 68, 0.58)';
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1 + notch, y1);
    ctx.lineTo(x2 - notch, y1);
    ctx.lineTo(x2 - notch, y1 + notch);
    ctx.lineTo(x2, y1 + notch);
    ctx.lineTo(x2, y2 - notch);
    ctx.lineTo(x2 - notch, y2 - notch);
    ctx.lineTo(x2 - notch, y2);
    ctx.lineTo(x1 + notch, y2);
    ctx.lineTo(x1 + notch, y2 - notch);
    ctx.lineTo(x1, y2 - notch);
    ctx.lineTo(x1, y1 + notch);
    ctx.lineTo(x1 + notch, y1 + notch);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  drawSteppedFrame(outerPad, 1.8, 0.95);
  drawSteppedFrame(innerPad, 1.1, 0.65);

  // 3. Top Center Chamfered Royal Navy Header Shield
  const topShieldTopW = Math.min(logicalW * (isBanner ? 0.5 : 0.62), 680);
  const topShieldBotW = topShieldTopW - topShieldH * 1.1;
  const cx = logicalW / 2;
  const goldTrimGrad = ctx.createLinearGradient(cx - topShieldTopW / 2, 0, cx + topShieldTopW / 2, topShieldH);
  goldTrimGrad.addColorStop(0, '#B08532');
  goldTrimGrad.addColorStop(0.5, '#F2DC94');
  goldTrimGrad.addColorStop(1, '#9E7426');

  ctx.save();
  ctx.shadowColor = 'rgba(6, 17, 34, 0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  const topShieldGrad = ctx.createLinearGradient(0, 0, 0, topShieldH);
  topShieldGrad.addColorStop(0, '#091B34');
  topShieldGrad.addColorStop(1, '#132F55');
  ctx.fillStyle = topShieldGrad;
  ctx.beginPath();
  ctx.moveTo(cx - topShieldTopW / 2, 0);
  ctx.lineTo(cx + topShieldTopW / 2, 0);
  ctx.lineTo(cx + topShieldBotW / 2, topShieldH);
  ctx.lineTo(cx - topShieldBotW / 2, topShieldH);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = goldTrimGrad;
  ctx.stroke();
  ctx.restore();

  // Header brand + logo inside top shield
  const hdrLogoR = isBanner ? 21 : 27;
  const brandTitle = (branding.brandName ?? 'TƯ VẤN THẨM MỸ').trim().toUpperCase();
  const brandSub = (branding.subTitle ?? 'CHUẨN Y KHOA ĐÀ NẴNG').trim().toUpperCase();
  const maxHdrTextW = Math.max(200, topShieldBotW - hdrLogoR * 2 - 58);

  ctx.save();
  const logoCenterX = cx - topShieldBotW / 2 + 34 + hdrLogoR;
  const logoCenterY = topShieldH / 2 - 2;
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, hdrLogoR, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    const innerPadL = hdrLogoR * 0.22;
    const availL = hdrLogoR * 2 - innerPadL * 2;
    const imgAspect = logoImg.naturalWidth / (logoImg.naturalHeight || 1);
    const dw = imgAspect > 1 ? availL : availL * imgAspect;
    const dh = imgAspect > 1 ? availL / imgAspect : availL;
    ctx.drawImage(logoImg, logoCenterX - dw / 2, logoCenterY - dh / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = '#DFBC66';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, hdrLogoR, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawLotusMedicalEmblem(ctx, logoCenterX, logoCenterY, hdrLogoR * 1.15, '#DFBC66');
  }

  const hdrTextX = logoCenterX + hdrLogoR + 14;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (brandTitle && brandSub) {
    ctx.fillStyle = '#E8CA7A';
    ctx.font = `bold ${isBanner ? 18 : 22}px ${resolveFontFamily(template.fontHeading, 'serif')}`;
    ctx.fillText(brandTitle, hdrTextX, logoCenterY - (isBanner ? 9 : 11), maxHdrTextW);

    ctx.fillStyle = '#F7F1E3';
    ctx.font = `600 ${isBanner ? 12 : 14}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(brandSub, hdrTextX, logoCenterY + (isBanner ? 11 : 13), maxHdrTextW);
  } else if (brandTitle) {
    ctx.fillStyle = '#E8CA7A';
    ctx.font = `bold ${isBanner ? 20 : 24}px ${resolveFontFamily(template.fontHeading, 'serif')}`;
    ctx.fillText(brandTitle, hdrTextX, logoCenterY, maxHdrTextW);
  }
  ctx.restore();

  // 4. Render Two Media Slots (Khung 1 - Trước & Khung 2 - Sau) with Gold Rims and Labels
  const renderSingleMediaSlot = (
    rect: RectBounds,
    media: CanvasMediaInput,
    adj: ImageAdjustments,
    label: string
  ) => {
    const cardRadius = 16;
    ctx.save();
    ctx.shadowColor = 'rgba(9, 25, 48, 0.35)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#FAF6EC';
    ctx.beginPath();
    ctx.roundRect(rect.x - 5, rect.y - 5, rect.width + 10, rect.height + 10, cardRadius + 4);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
    ctx.clip();
    drawTransformedMedia(ctx, media, rect, adj, slotHolePunchOnly);
    ctx.restore();

    ctx.save();
    const frameGrad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height);
    frameGrad.addColorStop(0, '#A87D2A');
    frameGrad.addColorStop(0.4, '#F4DF9B');
    frameGrad.addColorStop(0.75, '#C89E44');
    frameGrad.addColorStop(1, '#8E661D');
    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(200, 158, 68, 0.48)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(rect.x - 5, rect.y - 5, rect.width + 10, rect.height + 10, cardRadius + 4);
    ctx.stroke();
    ctx.restore();

    if (label.trim()) {
      drawStylizedBadge(ctx, label.toUpperCase(), rect.x + rect.width / 2, rect.y + 32, true, template, rect.width - 28);
    }
  };

  renderSingleMediaSlot(slot1, beforeMedia, beforeAdj, branding.beforeLabel || 'TRƯỚC PHẪU THUẬT');
  renderSingleMediaSlot(slot2, afterMedia, afterAdj, branding.afterLabel || 'SAU PHẪU THUẬT');

  const vsText = (branding.vsLabel ?? 'VS').trim();
  if (vsText) {
    const vsX = (slot1.x + slot1.width + slot2.x) / 2;
    const vsY = (slot1.y + slot1.height + slot2.y) / 2;
    ctx.save();
    ctx.fillStyle = '#0B213E';
    ctx.beginPath();
    ctx.arc(vsX, vsY, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#F3E5AB';
    ctx.font = 'bold 14px Montserrat, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(vsText, vsX, vsY);
    ctx.restore();
  }

  // 5. Bottom Center Chamfered Royal Navy Hotline / Zalo Shield
  const botShieldBotW = Math.min(logicalW * (isBanner ? 0.52 : 0.64), 700);
  const botShieldTopW = botShieldBotW - botShieldH * 1.1;
  const botTopY = logicalH - botShieldH;

  ctx.save();
  ctx.shadowColor = 'rgba(6, 17, 34, 0.4)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = -4;
  const botGrad = ctx.createLinearGradient(0, botTopY, 0, logicalH);
  botGrad.addColorStop(0, '#132F55');
  botGrad.addColorStop(1, '#08182E');
  ctx.fillStyle = botGrad;
  ctx.beginPath();
  ctx.moveTo(cx - botShieldTopW / 2, botTopY);
  ctx.lineTo(cx + botShieldTopW / 2, botTopY);
  ctx.lineTo(cx + botShieldBotW / 2, logicalH);
  ctx.lineTo(cx - botShieldBotW / 2, logicalH);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = goldTrimGrad;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  const maxBotTextW = Math.max(200, botShieldTopW - 44);
  const botSubText = stripLuxuryEmoji(
    branding.showAddress && branding.address.trim()
      ? branding.address.trim()
      : (branding.promoText ?? 'Đà Nẵng & Các Khu Vực Lân Cận').trim()
  );
  const hotlineText = fullHotline || 'HOTLINE / ZALO: 0327.168.817';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (botSubText) {
    ctx.fillStyle = '#F2D587';
    ctx.font = `bold ${isBanner ? 19 : 23}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(hotlineText, cx, botTopY + botShieldH * 0.38, maxBotTextW);

    ctx.fillStyle = '#F5EFE2';
    ctx.font = `500 ${isBanner ? 14 : 16}px ${resolveFontFamily('serif', 'serif')}`;
    ctx.fillText(botSubText, cx, botTopY + botShieldH * 0.69, maxBotTextW);
  } else {
    ctx.fillStyle = '#F2D587';
    ctx.font = `bold ${isBanner ? 21 : 25}px Montserrat, "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(hotlineText, cx, botTopY + botShieldH * 0.52, maxBotTextW);
  }
  ctx.restore();
}

/**
 * Main render function with distinct, customized styles per 1-slot, 2-slot, 3-slot, and 4-slot template
 */
function fillTemplateBackground(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  template: TemplateDefinition,
  refBgImg?: HTMLImageElement | null
) {
  if (template.id === 'royal_navy_silk_exact') {
    return;
  }

  if (template.id === 'single_royal_navy_silk' || template.id === 'dual_royal_navy_silk') {
    const navyBase = ctx.createLinearGradient(0, 0, logicalW, logicalH);
    navyBase.addColorStop(0, '#0E2646');
    navyBase.addColorStop(0.5, '#0B213E');
    navyBase.addColorStop(1, '#071529');
    ctx.fillStyle = navyBase;
    ctx.fillRect(0, 0, logicalW, logicalH);

    // Embed reference luxury poster background cleanly if preloaded, then mask static middle text zones
    if (refBgImg && refBgImg.naturalWidth > 0 && refBgImg.naturalHeight > 0) {
      const imgAspect = refBgImg.naturalWidth / refBgImg.naturalHeight;
      const canvasAspect = logicalW / logicalH;
      let drawW = logicalW;
      let drawH = logicalH;
      let drawX = 0;
      let drawY = 0;
      if (imgAspect > canvasAspect) {
        drawW = logicalH * imgAspect;
        drawX = (logicalW - drawW) / 2;
      } else {
        drawH = logicalW / imgAspect;
        drawY = (logicalH - drawH) / 2;
      }
      ctx.drawImage(refBgImg, drawX, drawY, drawW, drawH);

      // Subtle architectural dark navy bevel covering bottom-right corner mark
      ctx.save();
      const cornerW = logicalW * 0.16;
      const cornerH = logicalH * 0.14;
      const cornerGrad = ctx.createLinearGradient(logicalW - cornerW, logicalH - cornerH, logicalW, logicalH);
      cornerGrad.addColorStop(0, 'rgba(10, 29, 55, 0)');
      cornerGrad.addColorStop(0.38, '#0B203C');
      cornerGrad.addColorStop(1, '#071529');
      ctx.fillStyle = cornerGrad;
      ctx.fillRect(logicalW - cornerW, logicalH - cornerH, cornerW, cornerH);
      ctx.restore();
    }

    // Smooth feathered ivory sanctuary veil covering static reference text & lotus while preserving silk drapes
    const isBanner = logicalW / logicalH > 1.35;
    ctx.save();
    if (isBanner) {
      const veilGrad = ctx.createLinearGradient(0, 0, logicalW, logicalH);
      veilGrad.addColorStop(0, '#F7F2E6');
      veilGrad.addColorStop(0.65, '#FAF6EC');
      veilGrad.addColorStop(1, '#EFE7D4');
      ctx.fillStyle = veilGrad;
      ctx.fillRect(0, 0, logicalW, logicalH);
    } else {
      const refAspect =
        refBgImg && refBgImg.naturalWidth > 0 && refBgImg.naturalHeight > 0
          ? refBgImg.naturalWidth / refBgImg.naturalHeight
          : 0.8;
      const canvasAspect = logicalW / logicalH;
      const refW = refAspect > canvasAspect ? logicalH * refAspect : logicalW;
      const refH = refAspect > canvasAspect ? logicalH : logicalW / refAspect;
      const refX = (logicalW - refW) / 2;
      const refY = (logicalH - refH) / 2;
      const rx = (u: number) => refX + refW * u;
      const ry = (v: number) => refY + refH * v;

      const maskGrad = ctx.createLinearGradient(rx(0.055), 0, rx(0.115), 0);
      maskGrad.addColorStop(0, 'rgba(247, 242, 232, 0)');
      maskGrad.addColorStop(0.65, 'rgba(249, 245, 236, 0.95)');
      maskGrad.addColorStop(1, '#FAF6EC');
      ctx.fillStyle = maskGrad;
      ctx.beginPath();
      ctx.moveTo(rx(0.055), Math.min(0, ry(0.0)));
      ctx.lineTo(rx(0.72), Math.min(0, ry(0.0)));
      const maxV = template.id === 'dual_royal_navy_silk' ? 0.94 : 0.585;
      ctx.lineTo(rx(0.955), ry(maxV));
      ctx.lineTo(rx(0.84), ry(maxV + 0.05));
      ctx.lineTo(rx(0.095), ry(maxV));
      ctx.lineTo(rx(0.055), ry(0.41));
      ctx.closePath();
      ctx.fill();

      if (template.id === 'single_royal_navy_silk') {
        const vFade = ctx.createLinearGradient(0, ry(0.54), 0, ry(0.63));
        vFade.addColorStop(0, '#FAF6EC');
        vFade.addColorStop(0.6, 'rgba(250, 246, 236, 0.92)');
        vFade.addColorStop(1, 'rgba(250, 246, 236, 0)');
        ctx.fillStyle = vFade;
        ctx.fillRect(rx(0.1), ry(0.52), refW * 0.78, refH * 0.115);
      }
    }
    ctx.restore();
    return;
  }

  const isLightTheme =
    template.id === 'minimal_silk_ivory' ||
    template.id === 'triptych_silk_ivory' ||
    template.id === 'quad_clinical_strip';

  const bgGrad = ctx.createLinearGradient(0, 0, logicalW, logicalH);
  if (isLightTheme) {
    bgGrad.addColorStop(0, '#FAF7F2');
    bgGrad.addColorStop(1, '#EFE7DC');
  } else if (template.id === 'minimal_arch_editorial') {
    bgGrad.addColorStop(0, '#071411');
    bgGrad.addColorStop(0.5, '#0B1F1B');
    bgGrad.addColorStop(1, '#040B0A');
  } else if (
    template.id === 'minimal_luxe_gold' ||
    template.id === 'triptych_editorial_hero' ||
    template.id === 'quad_minimal_zalo'
  ) {
    bgGrad.addColorStop(0, '#0B0A0E');
    bgGrad.addColorStop(0.5, '#131016');
    bgGrad.addColorStop(1, '#08070A');
  } else {
    bgGrad.addColorStop(0, template.bgColor);
    bgGrad.addColorStop(1, '#05070E');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, logicalW, logicalH);
}

/**
 * Main render function with distinct, customized styles per 1-slot, 2-slot, 3-slot, and 4-slot template
 */
export function renderSurgeryComparisonCanvas({
  canvas,
  ratio,
  template,
  beforeImg,
  afterImg,
  slotMedias,
  logoImg,
  refBgImg,
  beforeAdj,
  afterAdj,
  slotAdjs,
  branding,
  scaleMultiplier = 1,
  skipBackgroundFill = false,
  slotHolePunchOnly = false,
  canvasAlpha = false,
}: RenderCanvasOptions) {
  const baseDim = getDimensionsForRatio(ratio);
  const width = Math.round(baseDim.width * scaleMultiplier);
  const height = Math.round(baseDim.height * scaleMultiplier);

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d', { alpha: canvasAlpha });
  if (!ctx) return;

  if (canvasAlpha) {
    ctx.clearRect(0, 0, width, height);
  }

  ctx.save();
  ctx.scale(scaleMultiplier, scaleMultiplier);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const logicalW = baseDim.width;
  const logicalH = baseDim.height;
  const isBanner = ratio === '16:9' || ratio === '1.91:1';
  const isLightTheme =
    template.id === 'minimal_silk_ivory' ||
    template.id === 'triptych_silk_ivory' ||
    template.id === 'quad_clinical_strip' ||
    template.id === 'single_royal_navy_silk';

  // Resolve active media & adjustments arrays seamlessly
  const mediaList: CanvasMediaInput[] = [
    slotMedias?.[0] !== undefined ? slotMedias[0] : beforeImg,
    slotMedias?.[1] !== undefined ? slotMedias[1] : afterImg,
    slotMedias?.[2] ?? afterImg ?? beforeImg,
    slotMedias?.[3] ?? beforeImg ?? afterImg,
  ];
  const adjList: ImageAdjustments[] = [
    slotAdjs?.[0] ?? beforeAdj,
    slotAdjs?.[1] ?? afterAdj,
    slotAdjs?.[2] ?? afterAdj,
    slotAdjs?.[3] ?? afterAdj,
  ];

  // 1. Fill base canvas background
  if (!skipBackgroundFill) {
    fillTemplateBackground(ctx, logicalW, logicalH, template, refBgImg);
  }

  // Formatted Hotline / Zalo text
  const formattedPhone = formatPhoneNumber((branding.hotline ?? '').trim());
  const hotPrefix = (branding.hotlineLabel ?? '').trim().toUpperCase();
  const fullHotline =
    hotPrefix && formattedPhone
      ? `${hotPrefix}: ${formattedPhone}`
      : hotPrefix
      ? `${hotPrefix}`
      : formattedPhone
      ? `${formattedPhone}`
      : '';

  const slotLabels = [
    branding.beforeLabel ?? 'TRƯỚC PHẪU THUẬT',
    branding.afterLabel ?? 'SAU PHẪU THUẬT',
    branding.slot3Label ?? 'GÓC NGHIÊNG HOÀN THIỆN',
    branding.slot4Label ?? 'SAU 1 THÁNG ỔN ĐỊNH',
  ];
  const vsText = (branding.vsLabel ?? 'VS').trim();
  const slotCount = getTemplateSlotCount(template.id);

  // =========================================================================
  // 1-SLOT TEMPLATES: single_royal_navy_silk
  // =========================================================================
  if (slotCount === 1) {
    drawRoyalNavySilkSinglePoster(
      ctx,
      logicalW,
      logicalH,
      ratio,
      logoImg,
      mediaList[0],
      adjList[0],
      branding,
      template,
      fullHotline,
      slotHolePunchOnly
    );
  } else if (slotCount === 2 && template.id === 'dual_royal_navy_silk') {
    drawRoyalNavySilkDualPoster(
      ctx,
      logicalW,
      logicalH,
      ratio,
      logoImg,
      mediaList[0],
      mediaList[1],
      adjList[0],
      adjList[1],
      branding,
      template,
      fullHotline,
      slotHolePunchOnly
    );
  } else if (slotCount === 2 && template.id === 'royal_navy_silk_exact') {
    drawRoyalNavySilkExactPoster(
      ctx,
      logicalW,
      logicalH,
      ratio,
      logoImg,
      mediaList[0],
      mediaList[1],
      adjList[0],
      adjList[1],
      branding,
      template,
      fullHotline,
      slotHolePunchOnly
    );
  } else if ((slotCount === 3 || slotCount === 4) && (template.id === 'triptych_royal_navy_silk' || template.id === 'triptych_asymmetric_royal_navy' || template.id === 'quad_royal_navy_silk')) {
    drawRoyalNavySilkMultiPoster(
      ctx,
      logicalW,
      logicalH,
      ratio,
      logoImg,
      mediaList,
      adjList,
      slotLabels.map((l, i) => {
        if (l && l !== `Khung ${i+1}`) return l;
        if (template.id === 'triptych_asymmetric_royal_navy') {
          return i === 0 ? 'TRƯỚC PHẪU THUẬT' : i === 1 ? 'SAU PHẪU THUẬT' : 'GÓC NGHIÊNG HOÀN THIỆN';
        }
        return l;
      }),
      vsText,
      branding,
      template,
      fullHotline,
      slotHolePunchOnly
    );
  } else if (slotCount === 3 || slotCount === 4) {
    const layout = calculateMultiSlotBounds(template.id, ratio, logicalW, logicalH);
    const isMinimalMulti = isMinimalOnlyTemplate(template.id);
    const cardRadius = isLightTheme ? 20 : template.id === 'triptych_editorial_hero' || template.id === 'quad_minimal_zalo' ? 14 : 8;

    // Subtle ivory hairline border
    if (isLightTheme) {
      ctx.save();
      ctx.strokeStyle = 'rgba(183, 110, 121, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(12, 12, logicalW - 24, logicalH - 24);
      ctx.restore();
    }

    layout.slotRects.forEach((rect, idx) => {
      const isHighlightSlot = idx === slotCount - 1 || (slotCount === 4 && idx === 1);

      if (isLightTheme) {
        ctx.save();
        ctx.shadowColor = 'rgba(42, 30, 26, 0.14)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 6;
        ctx.fillStyle = '#E8DFD5';
        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
      ctx.clip();
      drawTransformedMedia(ctx, mediaList[idx], rect, adjList[idx], slotHolePunchOnly);
      ctx.restore();

      // Refined border per slot
      ctx.save();
      ctx.lineWidth = isHighlightSlot ? 2.2 : 1.3;
      if (isLightTheme) {
        ctx.strokeStyle = isHighlightSlot ? '#C98992' : '#D8CDC1';
      } else {
        ctx.strokeStyle = isHighlightSlot ? 'rgba(249, 231, 159, 0.72)' : 'rgba(212, 175, 55, 0.34)';
      }
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
      ctx.stroke();
      ctx.restore();

      // Badge positioned cleanly near top center of each slot
      const badgeY = rect.y + (rect.height < 260 ? 28 : 38);
      drawStylizedBadge(
        ctx,
        slotLabels[idx],
        rect.x + rect.width / 2,
        badgeY,
        isHighlightSlot,
        template,
        rect.width - 20
      );
    });

    // Center diamond emblem on 2x2 quad grids when VS text is set
    if (slotCount === 4 && vsText && layout.slotRects.length === 4 && !(isBanner && template.id === 'quad_clinical_strip')) {
      const topLeft = layout.slotRects[0];
      const botRight = layout.slotRects[3];
      const centerX = (topLeft.x + topLeft.width + botRight.x) / 2;
      const centerY = (topLeft.y + topLeft.height + botRight.y) / 2;
      drawDiamondVsMedallion(
        ctx,
        vsText,
        centerX,
        centerY,
        isLightTheme ? '#FAF7F2' : '#0B0D14',
        isLightTheme ? '#B76E79' : '#D4AF37',
        isLightTheme ? '#B76E79' : '#F9E79F',
        18
      );
    }

    if (isMinimalMulti) {
      drawLuxuryZaloCTA(
        ctx,
        fullHotline,
        logicalW / 2,
        layout.footerRect.y + layout.footerRect.height / 2,
        logicalW - 48,
        template
      );
    } else {
      drawStandardHospitalHeader(ctx, logicalW, layout.headerRect.height, logoImg, branding, template);
      drawStandardHospitalFooter(
        ctx,
        logicalW,
        logicalH,
        layout.footerRect,
        fullHotline,
        branding,
        template,
        isBanner,
        false
      );
    }
  } else if (template.id === 'minimal_luxe_gold') {
    const outerPad = isBanner ? 18 : 24;
    const footerBandH = isBanner ? 90 : ratio === '9:16' ? 128 : 108;
    const innerPad = 14;
    const frameX = outerPad;
    const frameY = outerPad;
    const frameW = logicalW - outerPad * 2;
    const frameH = logicalH - outerPad * 2;

    const mediaX = frameX + innerPad;
    const mediaY = frameY + innerPad;
    const mediaW = frameW - innerPad * 2;
    const mediaH = frameH - innerPad - footerBandH;
    const gap = 10;
    const colW = (mediaW - gap) / 2;

    const beforeRect = { x: mediaX, y: mediaY, width: colW, height: mediaH };
    const afterRect = { x: mediaX + colW + gap, y: mediaY, width: colW, height: mediaH };

    drawTransformedMedia(ctx, mediaList[0], beforeRect, adjList[0], slotHolePunchOnly);
    drawTransformedMedia(ctx, mediaList[1], afterRect, adjList[1], slotHolePunchOnly);

    ctx.save();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
    ctx.strokeRect(beforeRect.x, beforeRect.y, beforeRect.width, beforeRect.height);
    ctx.strokeStyle = 'rgba(249, 231, 159, 0.55)';
    ctx.strokeRect(afterRect.x, afterRect.y, afterRect.width, afterRect.height);
    ctx.restore();

    const seamX = mediaX + colW + gap / 2;
    ctx.save();
    const seamGrad = ctx.createLinearGradient(seamX, mediaY, seamX, mediaY + mediaH);
    seamGrad.addColorStop(0, 'rgba(212, 175, 55, 0.2)');
    seamGrad.addColorStop(0.5, '#F3E5AB');
    seamGrad.addColorStop(1, 'rgba(212, 175, 55, 0.2)');
    ctx.strokeStyle = seamGrad;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(seamX, mediaY);
    ctx.lineTo(seamX, mediaY + mediaH);
    ctx.stroke();
    ctx.restore();

    if (vsText) {
      drawDiamondVsMedallion(ctx, vsText, seamX, mediaY + mediaH / 2, '#0C0B0E', '#D4AF37', '#F9E79F', 23);
    }

    ctx.save();
    const goldFrameGrad = ctx.createLinearGradient(frameX, frameY, frameX + frameW, frameY + frameH);
    goldFrameGrad.addColorStop(0, '#B8860B');
    goldFrameGrad.addColorStop(0.5, '#F9E79F');
    goldFrameGrad.addColorStop(1, '#D4AF37');
    ctx.strokeStyle = goldFrameGrad;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(frameX, frameY, frameW, frameH);

    const cornerLen = 20;
    ctx.lineWidth = 3;
    const drawCorner = (cx: number, cy: number, dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * cornerLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * cornerLen, cy);
      ctx.stroke();
    };
    drawCorner(frameX, frameY, 1, 1);
    drawCorner(frameX + frameW, frameY, -1, 1);
    drawCorner(frameX, frameY + frameH, 1, -1);
    drawCorner(frameX + frameW, frameY + frameH, -1, -1);
    ctx.restore();

    drawStylizedBadge(ctx, slotLabels[0], beforeRect.x + beforeRect.width / 2, beforeRect.y + 44, false, template, beforeRect.width - 24);
    drawStylizedBadge(ctx, slotLabels[1], afterRect.x + afterRect.width / 2, afterRect.y + 44, true, template, afterRect.width - 24);

    drawLuxuryZaloCTA(
      ctx,
      fullHotline,
      logicalW / 2,
      mediaY + mediaH + footerBandH / 2,
      frameW - 48,
      template
    );
  } else if (template.id === 'minimal_silk_ivory') {
    const outerPad = isBanner ? 20 : 28;
    const footerBandH = isBanner ? 86 : ratio === '9:16' ? 126 : 106;
    const gap = isBanner ? 14 : 18;
    const mediaW = logicalW - outerPad * 2;
    const mediaH = logicalH - outerPad - footerBandH;
    const colW = (mediaW - gap) / 2;
    const cardRadius = 22;

    const beforeRect = { x: outerPad, y: outerPad, width: colW, height: mediaH };
    const afterRect = { x: outerPad + colW + gap, y: outerPad, width: colW, height: mediaH };

    ctx.save();
    ctx.strokeStyle = 'rgba(183, 110, 121, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(12, 12, logicalW - 24, logicalH - 24);
    ctx.restore();

    const drawIvoryPhotoCard = (
      rect: RectBounds,
      media: CanvasMediaInput,
      adj: ImageAdjustments,
      borderStroke: string
    ) => {
      ctx.save();
      ctx.shadowColor = 'rgba(42, 30, 26, 0.16)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#E8DFD5';
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
      ctx.clip();
      drawTransformedMedia(ctx, media, rect, adj, slotHolePunchOnly);
      ctx.restore();

      ctx.save();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = borderStroke;
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
      ctx.stroke();
      ctx.restore();
    };

    drawIvoryPhotoCard(beforeRect, mediaList[0], adjList[0], '#D8CDC1');
    drawIvoryPhotoCard(afterRect, mediaList[1], adjList[1], '#C98992');

    if (vsText) {
      const midX = outerPad + colW + gap / 2;
      const midY = outerPad + mediaH / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(42, 30, 26, 0.18)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#FAF7F2';
      ctx.strokeStyle = '#B76E79';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(midX, midY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();

      ctx.fillStyle = '#B76E79';
      ctx.font = 'bold 13px "Playfair Display", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(vsText, midX, midY + 1, 36);
      ctx.restore();
    }

    drawStylizedBadge(ctx, slotLabels[0], beforeRect.x + beforeRect.width / 2, beforeRect.y + 44, false, template, beforeRect.width - 24);
    drawStylizedBadge(ctx, slotLabels[1], afterRect.x + afterRect.width / 2, afterRect.y + 44, true, template, afterRect.width - 24);

    drawLuxuryZaloCTA(
      ctx,
      fullHotline,
      logicalW / 2,
      outerPad + mediaH + footerBandH / 2,
      logicalW - outerPad * 2,
      template
    );
  } else if (template.id === 'minimal_diagonal_prism') {
    const slantX = Math.round(logicalW * 0.068);
    const midX = logicalW / 2;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(midX + slantX, 0);
    ctx.lineTo(midX - slantX, logicalH);
    ctx.lineTo(0, logicalH);
    ctx.closePath();
    ctx.clip();
    drawTransformedMedia(
      ctx,
      mediaList[0],
      { x: 0, y: 0, width: midX + slantX, height: logicalH },
      adjList[0],
      slotHolePunchOnly
    );
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(midX + slantX, 0);
    ctx.lineTo(logicalW, 0);
    ctx.lineTo(logicalW, logicalH);
    ctx.lineTo(midX - slantX, logicalH);
    ctx.closePath();
    ctx.clip();
    drawTransformedMedia(
      ctx,
      mediaList[1],
      { x: midX - slantX, y: 0, width: logicalW - (midX - slantX), height: logicalH },
      adjList[1],
      slotHolePunchOnly
    );
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 5;
    const seamGrad = ctx.createLinearGradient(midX + slantX, 0, midX - slantX, logicalH);
    seamGrad.addColorStop(0, '#F8FAFC');
    seamGrad.addColorStop(0.5, '#F472B6');
    seamGrad.addColorStop(1, '#C084FC');
    ctx.strokeStyle = seamGrad;
    ctx.shadowColor = 'rgba(244, 114, 182, 0.75)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(midX + slantX, 0);
    ctx.lineTo(midX - slantX, logicalH);
    ctx.stroke();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(midX + slantX, 0);
    ctx.lineTo(midX - slantX, logicalH);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    const scrimH = Math.min(200, logicalH * 0.22);
    const scrimGrad = ctx.createLinearGradient(0, logicalH - scrimH, 0, logicalH);
    scrimGrad.addColorStop(0, 'rgba(7, 9, 19, 0)');
    scrimGrad.addColorStop(0.55, 'rgba(7, 9, 19, 0.55)');
    scrimGrad.addColorStop(1, 'rgba(7, 9, 19, 0.88)');
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(0, logicalH - scrimH, logicalW, scrimH);
    ctx.restore();

    if (vsText) {
      const t = 0.44;
      const vsX = (midX + slantX) * (1 - t) + (midX - slantX) * t;
      const vsY = logicalH * t;
      drawDiamondVsMedallion(ctx, vsText, vsX, vsY, '#0B0E1D', '#F472B6', '#F8FAFC', 22);
    }

    drawStylizedBadge(ctx, slotLabels[0], logicalW * 0.24, 48, false, template, logicalW * 0.42);
    drawStylizedBadge(ctx, slotLabels[1], logicalW * 0.76, 48, true, template, logicalW * 0.42);

    drawLuxuryZaloCTA(
      ctx,
      fullHotline,
      logicalW / 2,
      logicalH - (isBanner ? 48 : 58),
      logicalW - 80,
      template
    );
  } else if (template.id === 'minimal_arch_editorial') {
    const outerPad = isBanner ? 20 : 28;
    const footerBandH = isBanner ? 88 : ratio === '9:16' ? 128 : 108;
    const gap = isBanner ? 16 : 22;
    const mediaW = logicalW - outerPad * 2;
    const mediaH = logicalH - outerPad - footerBandH;
    const colW = (mediaW - gap) / 2;

    const beforeRect = { x: outerPad, y: outerPad, width: colW, height: mediaH };
    const afterRect = { x: outerPad + colW + gap, y: outerPad, width: colW, height: mediaH };
    const archTopR = Math.min(colW / 2, mediaH * 0.45);
    const archBotR = 16;

    const drawArchFrame = (
      rect: RectBounds,
      media: CanvasMediaInput,
      adj: ImageAdjustments,
      isAfterArch: boolean
    ) => {
      if (isAfterArch) {
        ctx.save();
        ctx.strokeStyle = 'rgba(200, 157, 102, 0.26)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(rect.x - 6, rect.y - 6, rect.width + 12, rect.height + 12, [
          archTopR + 6,
          archTopR + 6,
          archBotR + 4,
          archBotR + 4,
        ]);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, [archTopR, archTopR, archBotR, archBotR]);
      ctx.clip();
      drawTransformedMedia(ctx, media, rect, adj, slotHolePunchOnly);
      ctx.restore();

      ctx.save();
      if (isAfterArch) {
        const gGrad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height);
        gGrad.addColorStop(0, '#B5844A');
        gGrad.addColorStop(0.5, '#F3DFC1');
        gGrad.addColorStop(1, '#C89D66');
        ctx.strokeStyle = gGrad;
        ctx.lineWidth = 2.6;
      } else {
        ctx.strokeStyle = 'rgba(200, 157, 102, 0.48)';
        ctx.lineWidth = 1.5;
      }
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, [archTopR, archTopR, archBotR, archBotR]);
      ctx.stroke();
      ctx.restore();
    };

    drawArchFrame(beforeRect, mediaList[0], adjList[0], false);
    drawArchFrame(afterRect, mediaList[1], adjList[1], true);

    const midX = outerPad + colW + gap / 2;
    ctx.save();
    const filGrad = ctx.createLinearGradient(midX, outerPad + 40, midX, outerPad + mediaH - 20);
    filGrad.addColorStop(0, 'rgba(200, 157, 102, 0)');
    filGrad.addColorStop(0.5, 'rgba(243, 223, 193, 0.65)');
    filGrad.addColorStop(1, 'rgba(200, 157, 102, 0)');
    ctx.strokeStyle = filGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(midX, outerPad + 40);
    ctx.lineTo(midX, outerPad + mediaH - 20);
    ctx.stroke();
    ctx.restore();

    if (vsText) {
      drawDiamondVsMedallion(ctx, vsText, midX, outerPad + mediaH * 0.52, '#061210', '#C89D66', '#F3DFC1', 20);
    }

    const badgeY = outerPad + mediaH - 34;
    drawStylizedBadge(ctx, slotLabels[0], beforeRect.x + beforeRect.width / 2, badgeY, false, template, beforeRect.width - 24);
    drawStylizedBadge(ctx, slotLabels[1], afterRect.x + afterRect.width / 2, badgeY, true, template, afterRect.width - 24);

    drawLuxuryZaloCTA(
      ctx,
      fullHotline,
      logicalW / 2,
      outerPad + mediaH + footerBandH / 2,
      mediaW,
      template
    );
  } else {
    // =========================================================================
    // STANDARD 2-SLOT TEMPLATES: luxury_gold, diagonal_split, minimal_consult
    // =========================================================================
    const { headerHeight, footerHeight } = getTemplateLayoutConfig(template.id, ratio);
    const isMinimalConsult = isMinimalOnlyTemplate(template.id);
    const bounds = calculateSideBySideBounds(logicalW, logicalH, headerHeight, footerHeight, 6);

    if (template.id === 'diagonal_split') {
      const slantX = 70;
      const midX = logicalW / 2;
      const topY = bounds.beforeRect.y;
      const botY = bounds.beforeRect.y + bounds.beforeRect.height;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, topY);
      ctx.lineTo(midX + slantX, topY);
      ctx.lineTo(midX - slantX, botY);
      ctx.lineTo(0, botY);
      ctx.closePath();
      ctx.clip();
      drawTransformedMedia(
        ctx,
        mediaList[0],
        { x: 0, y: topY, width: midX + slantX, height: botY - topY },
        adjList[0],
        slotHolePunchOnly
      );
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(midX + slantX, topY);
      ctx.lineTo(logicalW, topY);
      ctx.lineTo(logicalW, botY);
      ctx.lineTo(midX - slantX, botY);
      ctx.closePath();
      ctx.clip();
      drawTransformedMedia(
        ctx,
        mediaList[1],
        { x: midX - slantX, y: topY, width: logicalW - (midX - slantX), height: botY - topY },
        adjList[1],
        slotHolePunchOnly
      );
      ctx.restore();

      ctx.save();
      ctx.lineWidth = 5;
      const seamGrad = ctx.createLinearGradient(midX + slantX, topY, midX - slantX, botY);
      seamGrad.addColorStop(0, '#EC4899');
      seamGrad.addColorStop(1, '#8B5CF6');
      ctx.strokeStyle = seamGrad;
      ctx.shadowColor = '#EC4899';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(midX + slantX, topY);
      ctx.lineTo(midX - slantX, botY);
      ctx.stroke();
      ctx.restore();
    } else {
      drawTransformedMedia(ctx, mediaList[0], bounds.beforeRect, adjList[0], slotHolePunchOnly);
      drawTransformedMedia(ctx, mediaList[1], bounds.afterRect, adjList[1], slotHolePunchOnly);

      if (bounds.dividerPos) {
        ctx.save();
        ctx.lineWidth = 3;
        const divGrad = ctx.createLinearGradient(
          bounds.dividerPos.x1,
          bounds.dividerPos.y1,
          bounds.dividerPos.x2,
          bounds.dividerPos.y2
        );
        divGrad.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
        divGrad.addColorStop(0.5, template.accentGold ? '#D4AF37' : template.primaryColor);
        divGrad.addColorStop(1, 'rgba(255, 255, 255, 0.1)');
        ctx.strokeStyle = divGrad;
        ctx.beginPath();
        ctx.moveTo(bounds.dividerPos.x1, bounds.dividerPos.y1);
        ctx.lineTo(bounds.dividerPos.x2, bounds.dividerPos.y2);
        ctx.stroke();

        if (vsText) {
          const midX = (bounds.dividerPos.x1 + bounds.dividerPos.x2) / 2;
          const midY = (bounds.dividerPos.y1 + bounds.dividerPos.y2) / 2;
          ctx.fillStyle = template.bgColor;
          ctx.strokeStyle = template.primaryColor;
          ctx.lineWidth = 2.5;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(midX, midY, 24, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.shadowColor = 'transparent';
          ctx.fillStyle = template.primaryColor;
          ctx.font = 'bold 14px Montserrat, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(vsText, midX, midY + 1, 42);
        }
        ctx.restore();
      }
    }

    drawStylizedBadge(
      ctx,
      slotLabels[0],
      bounds.beforeRect.x + bounds.beforeRect.width / 2,
      bounds.beforeRect.y + 44,
      false,
      template,
      bounds.beforeRect.width - 24
    );
    drawStylizedBadge(
      ctx,
      slotLabels[1],
      bounds.afterRect.x + bounds.afterRect.width / 2,
      bounds.afterRect.y + 44,
      true,
      template,
      bounds.afterRect.width - 24
    );

    if (!isMinimalConsult) {
      drawStandardHospitalHeader(ctx, logicalW, bounds.headerRect.height, logoImg, branding, template);
    }
    drawStandardHospitalFooter(
      ctx,
      logicalW,
      logicalH,
      bounds.footerRect,
      fullHotline,
      branding,
      template,
      isBanner,
      isMinimalConsult
    );
  }

  // 7. Security Watermark
  if (branding.showWatermark && branding.watermarkText.trim()) {
    ctx.save();
    ctx.translate(logicalW / 2, logicalH / 2);
    ctx.rotate((-20 * Math.PI) / 180);
    ctx.font = 'bold 28px Montserrat, "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = isLightTheme ? 'rgba(30, 24, 26, 0.16)' : 'rgba(255, 255, 255, 0.2)';
    ctx.shadowColor = isLightTheme ? 'rgba(255, 255, 255, 0.35)' : 'rgba(0, 0, 0, 0.22)';
    ctx.shadowBlur = 4;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(branding.watermarkText.trim(), 0, 0, logicalW * 0.9);
    ctx.restore();
  }

  // 8. Custom Stickers & Badges
  if (branding.stickers && branding.stickers.length > 0) {
    branding.stickers.forEach((sticker) => {
      drawStickerItem(ctx, logicalW, logicalH, sticker);
    });
  }

  ctx.restore();
}

function drawStickerItem(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  sticker: StickerItem
) {
  ctx.save();
  const x = (logicalW * sticker.xPercent) / 100;
  const y = (logicalH * sticker.yPercent) / 100;
  ctx.translate(x, y);
  if (sticker.rotation) {
    ctx.rotate((sticker.rotation * Math.PI) / 180);
  }
  const scale = sticker.scale ?? 1;
  ctx.scale(scale, scale);

  ctx.font = 'bold 20px Montserrat, "Plus Jakarta Sans", sans-serif';
  const text = sticker.text || 'Sticker';
  const textMetrics = ctx.measureText(text);
  const padX = 22;
  const h = 48;
  const w = textMetrics.width + padX * 2;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;

  const bg = sticker.bgColor || '#D4AF37';
  const fg = sticker.textColor || '#090D16';

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 24);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);

  ctx.restore();
}

/**
 * Draws only the dynamic media slots (without static headers, badges, shadows, or CTA).
 */
function drawDynamicTemplateMediaSlots(
  ctx: CanvasRenderingContext2D,
  opts: Omit<RenderCanvasOptions, 'canvas'>
) {
  const { ratio, template, beforeImg, afterImg, slotMedias, beforeAdj, afterAdj, slotAdjs } = opts;
  const baseDim = getDimensionsForRatio(ratio);
  const logicalW = baseDim.width;
  const logicalH = baseDim.height;
  const isBanner = ratio === '16:9' || ratio === '1.91:1';
  const isLightTheme =
    template.id === 'minimal_silk_ivory' ||
    template.id === 'triptych_silk_ivory' ||
    template.id === 'quad_clinical_strip';

  const mediaList: CanvasMediaInput[] = [
    slotMedias?.[0] !== undefined ? slotMedias[0] : beforeImg,
    slotMedias?.[1] !== undefined ? slotMedias[1] : afterImg,
    slotMedias?.[2] ?? afterImg ?? beforeImg,
    slotMedias?.[3] ?? beforeImg ?? afterImg,
  ];
  const adjList: ImageAdjustments[] = [
    slotAdjs?.[0] ?? beforeAdj,
    slotAdjs?.[1] ?? afterAdj,
    slotAdjs?.[2] ?? afterAdj,
    slotAdjs?.[3] ?? afterAdj,
  ];

  const slotCount = getTemplateSlotCount(template.id);

  if (slotCount === 1) {
    const layout = calculateMultiSlotBounds(template.id, ratio, logicalW, logicalH);
    const slotRect = layout.slotRects[0];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(slotRect.x, slotRect.y, slotRect.width, slotRect.height, 18);
    ctx.clip();
    drawTransformedMedia(ctx, mediaList[0], slotRect, adjList[0]);
    ctx.restore();
    return;
  }

  if (slotCount === 3 || slotCount === 4) {
    const layout = calculateMultiSlotBounds(template.id, ratio, logicalW, logicalH);
    const cardRadius = isLightTheme
      ? 20
      : template.id === 'triptych_editorial_hero' || template.id === 'quad_minimal_zalo'
      ? 14
      : 8;
    layout.slotRects.forEach((rect, idx) => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
      ctx.clip();
      drawTransformedMedia(ctx, mediaList[idx], rect, adjList[idx]);
      ctx.restore();
    });
    return;
  }

  if (template.id === 'minimal_luxe_gold') {
    const outerPad = isBanner ? 18 : 24;
    const footerBandH = isBanner ? 90 : ratio === '9:16' ? 128 : 108;
    const innerPad = 14;
    const frameW = logicalW - outerPad * 2;
    const frameH = logicalH - outerPad * 2;
    const mediaX = outerPad + innerPad;
    const mediaY = outerPad + innerPad;
    const mediaW = frameW - innerPad * 2;
    const mediaH = frameH - innerPad - footerBandH;
    const gap = 10;
    const colW = (mediaW - gap) / 2;
    drawTransformedMedia(ctx, mediaList[0], { x: mediaX, y: mediaY, width: colW, height: mediaH }, adjList[0]);
    drawTransformedMedia(
      ctx,
      mediaList[1],
      { x: mediaX + colW + gap, y: mediaY, width: colW, height: mediaH },
      adjList[1]
    );
    return;
  }

  if (template.id === 'minimal_silk_ivory') {
    const outerPad = isBanner ? 20 : 28;
    const footerBandH = isBanner ? 86 : ratio === '9:16' ? 126 : 106;
    const gap = isBanner ? 14 : 18;
    const mediaW = logicalW - outerPad * 2;
    const mediaH = logicalH - outerPad - footerBandH;
    const colW = (mediaW - gap) / 2;
    const cardRadius = 22;
    const rects = [
      { x: outerPad, y: outerPad, width: colW, height: mediaH },
      { x: outerPad + colW + gap, y: outerPad, width: colW, height: mediaH },
    ];
    rects.forEach((rect, idx) => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, cardRadius);
      ctx.clip();
      drawTransformedMedia(ctx, mediaList[idx], rect, adjList[idx]);
      ctx.restore();
    });
    return;
  }

  if (template.id === 'minimal_diagonal_prism') {
    const slantX = Math.round(logicalW * 0.068);
    const midX = logicalW / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(midX + slantX, 0);
    ctx.lineTo(midX - slantX, logicalH);
    ctx.lineTo(0, logicalH);
    ctx.closePath();
    ctx.clip();
    drawTransformedMedia(ctx, mediaList[0], { x: 0, y: 0, width: midX + slantX, height: logicalH }, adjList[0]);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(midX + slantX, 0);
    ctx.lineTo(logicalW, 0);
    ctx.lineTo(logicalW, logicalH);
    ctx.lineTo(midX - slantX, logicalH);
    ctx.closePath();
    ctx.clip();
    drawTransformedMedia(
      ctx,
      mediaList[1],
      { x: midX - slantX, y: 0, width: logicalW - (midX - slantX), height: logicalH },
      adjList[1]
    );
    ctx.restore();
    return;
  }

  if (template.id === 'minimal_arch_editorial') {
    const outerPad = isBanner ? 20 : 28;
    const footerBandH = isBanner ? 88 : ratio === '9:16' ? 128 : 108;
    const gap = isBanner ? 16 : 22;
    const mediaW = logicalW - outerPad * 2;
    const mediaH = logicalH - outerPad - footerBandH;
    const colW = (mediaW - gap) / 2;
    const archTopR = Math.min(colW / 2, mediaH * 0.45);
    const archBotR = 16;
    const rects = [
      { x: outerPad, y: outerPad, width: colW, height: mediaH },
      { x: outerPad + colW + gap, y: outerPad, width: colW, height: mediaH },
    ];
    rects.forEach((rect, idx) => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, [archTopR, archTopR, archBotR, archBotR]);
      ctx.clip();
      drawTransformedMedia(ctx, mediaList[idx], rect, adjList[idx]);
      ctx.restore();
    });
    return;
  }

  const { headerHeight, footerHeight } = getTemplateLayoutConfig(template.id, ratio);
  const bounds = calculateSideBySideBounds(logicalW, logicalH, headerHeight, footerHeight, 6);

  if (template.id === 'diagonal_split') {
    const slantX = 70;
    const midX = logicalW / 2;
    const topY = bounds.beforeRect.y;
    const botY = bounds.beforeRect.y + bounds.beforeRect.height;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.lineTo(midX + slantX, topY);
    ctx.lineTo(midX - slantX, botY);
    ctx.lineTo(0, botY);
    ctx.closePath();
    ctx.clip();
    drawTransformedMedia(ctx, mediaList[0], { x: 0, y: topY, width: midX + slantX, height: botY - topY }, adjList[0]);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(midX + slantX, topY);
    ctx.lineTo(logicalW, topY);
    ctx.lineTo(logicalW, botY);
    ctx.lineTo(midX - slantX, botY);
    ctx.closePath();
    ctx.clip();
    drawTransformedMedia(
      ctx,
      mediaList[1],
      { x: midX - slantX, y: topY, width: logicalW - (midX - slantX), height: botY - topY },
      adjList[1]
    );
    ctx.restore();
  } else {
    drawTransformedMedia(ctx, mediaList[0], bounds.beforeRect, adjList[0]);
    drawTransformedMedia(ctx, mediaList[1], bounds.afterRect, adjList[1]);
  }
}

/**
 * Pre-caches all static template chrome (headers, footers, shadows, borders, badges, CTA, watermark)
 * onto an offscreen overlay canvas once, allowing per-frame video compositing at 30-60 FPS without stutter.
 */
export function createFastVideoFrameRenderer(
  opts: Omit<RenderCanvasOptions, 'canvas'>
): (targetCanvas: HTMLCanvasElement) => void {
  const scaleMultiplier = opts.scaleMultiplier ?? 1;
  const baseDim = getDimensionsForRatio(opts.ratio);
  const logicalW = baseDim.width;
  const logicalH = baseDim.height;
  const width = Math.round(logicalW * scaleMultiplier);
  const height = Math.round(logicalH * scaleMultiplier);

  let overlayCanvas: HTMLCanvasElement | null = null;

  if (typeof document !== 'undefined') {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.width = width;
    overlayCanvas.height = height;
    renderSurgeryComparisonCanvas({
      ...opts,
      canvas: overlayCanvas,
      skipBackgroundFill: true,
      slotHolePunchOnly: true,
      canvasAlpha: true,
    });
  }

  return (targetCanvas: HTMLCanvasElement) => {
    if (!overlayCanvas) {
      renderSurgeryComparisonCanvas({ ...opts, canvas: targetCanvas });
      return;
    }

    if (targetCanvas.width !== width || targetCanvas.height !== height) {
      targetCanvas.width = width;
      targetCanvas.height = height;
    }

    const ctx = targetCanvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.save();
    ctx.scale(scaleMultiplier, scaleMultiplier);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    fillTemplateBackground(ctx, logicalW, logicalH, opts.template, opts.refBgImg);
    drawDynamicTemplateMediaSlots(ctx, opts);
    ctx.drawImage(overlayCanvas, 0, 0, logicalW, logicalH);

    ctx.restore();
  };
}
