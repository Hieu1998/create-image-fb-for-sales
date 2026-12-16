import {
  FacebookRatio,
  ImageAdjustments,
  RatioOption,
  TemplateId,
  TextAlignOption,
  TextFontFamily,
} from '../types';

export const RATIO_OPTIONS: RatioOption[] = [
  {
    id: '1:1',
    label: 'Vuông (1:1)',
    sublabel: '1080 x 1080 · Post Facebook Chuẩn',
    width: 1080,
    height: 1080,
    iconName: 'Square',
  },
  {
    id: '4:5',
    label: 'Dọc (4:5)',
    sublabel: '1080 x 1350 · Tối ưu Newsfeed Mobile',
    width: 1080,
    height: 1350,
    iconName: 'RectangleVertical',
  },
  {
    id: '9:16',
    label: 'Story/Reels (9:16)',
    sublabel: '1080 x 1920 · Facebook & IG Story',
    width: 1080,
    height: 1920,
    iconName: 'Smartphone',
  },
  {
    id: '16:9',
    label: 'Ngang (16:9)',
    sublabel: '1920 x 1080 · Banner & Video Cover',
    width: 1920,
    height: 1080,
    iconName: 'RectangleHorizontal',
  },
  {
    id: '1.91:1',
    label: 'Link/Banner (1.91:1)',
    sublabel: '1200 x 630 · Facebook Post Chia Sẻ',
    width: 1200,
    height: 630,
    iconName: 'Image',
  },
];

export function getDimensionsForRatio(ratio: FacebookRatio): { width: number; height: number } {
  const match = RATIO_OPTIONS.find((r) => r.id === ratio);
  return match ? { width: match.width, height: match.height } : { width: 1080, height: 1080 };
}

export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SplitLayoutBounds {
  headerRect: RectBounds;
  footerRect: RectBounds;
  beforeRect: RectBounds;
  afterRect: RectBounds;
  dividerPos?: { x1: number; y1: number; x2: number; y2: number };
}

/**
 * Calculates responsive bounding boxes for side-by-side comparison layout
 */
export function calculateSideBySideBounds(
  canvasWidth: number,
  canvasHeight: number,
  headerHeight: number = 160,
  footerHeight: number = 140,
  gap: number = 8
): SplitLayoutBounds {
  const safeHeaderH = Math.min(headerHeight, canvasHeight * 0.22);
  const safeFooterH = Math.min(footerHeight, canvasHeight * 0.2);
  const contentHeight = canvasHeight - safeHeaderH - safeFooterH;
  const contentWidth = canvasWidth;

  const halfWidth = (contentWidth - gap) / 2;

  return {
    headerRect: { x: 0, y: 0, width: canvasWidth, height: safeHeaderH },
    footerRect: { x: 0, y: canvasHeight - safeFooterH, width: canvasWidth, height: safeFooterH },
    beforeRect: { x: 0, y: safeHeaderH, width: halfWidth, height: contentHeight },
    afterRect: { x: halfWidth + gap, y: safeHeaderH, width: halfWidth, height: contentHeight },
    dividerPos: {
      x1: halfWidth + gap / 2,
      y1: safeHeaderH,
      x2: halfWidth + gap / 2,
      y2: safeHeaderH + contentHeight,
    },
  };
}

/**
 * Calculates responsive bounding boxes for top-bottom comparison layout (e.g., nose / jawline)
 */
export function calculateTopBottomBounds(
  canvasWidth: number,
  canvasHeight: number,
  headerHeight: number = 150,
  footerHeight: number = 130,
  gap: number = 8
): SplitLayoutBounds {
  const safeHeaderH = Math.min(headerHeight, canvasHeight * 0.2);
  const safeFooterH = Math.min(footerHeight, canvasHeight * 0.18);
  const contentHeight = canvasHeight - safeHeaderH - safeFooterH;
  const halfHeight = (contentHeight - gap) / 2;

  return {
    headerRect: { x: 0, y: 0, width: canvasWidth, height: safeHeaderH },
    footerRect: { x: 0, y: canvasHeight - safeFooterH, width: canvasWidth, height: safeFooterH },
    beforeRect: { x: 0, y: safeHeaderH, width: canvasWidth, height: halfHeight },
    afterRect: { x: 0, y: safeHeaderH + halfHeight + gap, width: canvasWidth, height: halfHeight },
    dividerPos: {
      x1: 0,
      y1: safeHeaderH + halfHeight + gap / 2,
      x2: canvasWidth,
      y2: safeHeaderH + halfHeight + gap / 2,
    },
  };
}

/**
 * Format hotline for display (e.g. 0988123456 -> 0988.123.456)
 */
export function formatPhoneNumber(phone: string): string {
  if (!phone) return '';
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (cleaned.length === 10) {
    return `${cleaned.slice(0, 4)}.${cleaned.slice(4, 7)}.${cleaned.slice(7)}`;
  }
  if (cleaned.length === 11) {
    return `${cleaned.slice(0, 4)}.${cleaned.slice(4, 7)}.${cleaned.slice(7)}`;
  }
  return phone;
}

/**
 * Truncate text cleanly with ellipsis if too long
 */
export function truncateText(text: string, maxChars: number): string {
  if (!text) return '';
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars - 1).trim() + '…';
}

/**
 * Returns number of media panels (1, 2, 3, or 4) required by a template
 */
export function getTemplateSlotCount(templateId: TemplateId): 1 | 2 | 3 | 4 {
  if (templateId === 'single_royal_navy_silk') {
    return 1;
  }
  if (
    templateId === 'dual_royal_navy_silk' ||
    templateId === 'royal_navy_silk_exact'
  ) {
    return 2;
  }
  if (
    templateId === 'triptych_luxury_gold' ||
    templateId === 'triptych_editorial_hero' ||
    templateId === 'triptych_silk_ivory' ||
    templateId === 'triptych_royal_navy_silk' ||
    templateId === 'triptych_asymmetric_royal_navy'
  ) {
    return 3;
  }
  if (
    templateId === 'quad_luxury_gold' ||
    templateId === 'quad_minimal_zalo' ||
    templateId === 'quad_clinical_strip' ||
    templateId === 'quad_royal_navy_silk'
  ) {
    return 4;
  }
  return 2;
}

/**
 * Identifies headerless minimal "Ảnh + Zalo" templates (including 3-slot & 4-slot minimal variants)
 */
export function isMinimalOnlyTemplate(templateId: TemplateId): boolean {
  return (
    templateId === 'minimal_consult' ||
    templateId === 'minimal_luxe_gold' ||
    templateId === 'minimal_silk_ivory' ||
    templateId === 'minimal_diagonal_prism' ||
    templateId === 'minimal_arch_editorial' ||
    templateId === 'triptych_editorial_hero' ||
    templateId === 'triptych_silk_ivory' ||
    templateId === 'quad_minimal_zalo' ||
    templateId === 'quad_clinical_strip'
  );
}

/**
 * Returns responsive header/footer heights tailored per template & Facebook aspect ratio
 */
export function getTemplateLayoutConfig(
  templateId: TemplateId,
  ratio: FacebookRatio
): { headerHeight: number; footerHeight: number; fullBleedMedia: boolean } {
  const isStory = ratio === '9:16';
  const isBanner = ratio === '16:9' || ratio === '1.91:1';

  if (
    templateId === 'single_royal_navy_silk' ||
    templateId === 'dual_royal_navy_silk' ||
    templateId === 'royal_navy_silk_exact' ||
    templateId === 'triptych_royal_navy_silk' ||
    templateId === 'quad_royal_navy_silk'
  ) {
    return {
      headerHeight: ratio === '1.91:1' ? 74 : isBanner ? 96 : isStory ? 126 : ratio === '4:5' ? 114 : 98,
      footerHeight: ratio === '1.91:1' ? 70 : isBanner ? 90 : isStory ? 118 : ratio === '4:5' ? 108 : 94,
      fullBleedMedia: false,
    };
  }

  if (templateId === 'minimal_diagonal_prism') {
    return {
      headerHeight: 0,
      footerHeight: 0,
      fullBleedMedia: true,
    };
  }

  if (isMinimalOnlyTemplate(templateId)) {
    return {
      headerHeight: 0,
      footerHeight: isStory ? 132 : isBanner ? 92 : 112,
      fullBleedMedia: false,
    };
  }

  return {
    headerHeight: isStory ? 230 : isBanner ? 135 : 160,
    footerHeight: isStory ? 270 : isBanner ? 165 : 205,
    fullBleedMedia: false,
  };
}

export interface MultiSlotLayoutBounds {
  headerRect: RectBounds;
  footerRect: RectBounds;
  slotRects: RectBounds[];
}

/**
 * Computes exact bounding rectangles for 1, 2, 3, or 4 media slots across all templates and aspect ratios.
 * Used identically by Canvas renderer and pointer hit-testing.
 */
export function calculateMultiSlotBounds(
  templateId: TemplateId,
  ratio: FacebookRatio,
  canvasWidth: number,
  canvasHeight: number
): MultiSlotLayoutBounds {
  const slotCount = getTemplateSlotCount(templateId);
  const { headerHeight, footerHeight } = getTemplateLayoutConfig(templateId, ratio);
  const isBanner = ratio === '16:9' || ratio === '1.91:1';
  const isStory = ratio === '9:16';

  if (slotCount === 1) {
    if (ratio === '1.91:1') {
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: headerHeight },
        footerRect: { x: 0, y: canvasHeight - footerHeight, width: canvasWidth, height: footerHeight },
        slotRects: [{ x: Math.round(canvasWidth * 0.52), y: 98, width: Math.round(canvasWidth * 0.41), height: canvasHeight - 196 }],
      };
    }
    if (ratio === '16:9') {
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: headerHeight },
        footerRect: { x: 0, y: canvasHeight - footerHeight, width: canvasWidth, height: footerHeight },
        slotRects: [{ x: Math.round(canvasWidth * 0.5), y: 148, width: Math.round(canvasWidth * 0.425), height: canvasHeight - 296 }],
      };
    }
    if (ratio === '9:16') {
      const slotW = Math.round(canvasWidth * 0.69);
      const slotH = Math.round(canvasHeight * 0.46);
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: headerHeight },
        footerRect: { x: 0, y: canvasHeight - footerHeight, width: canvasWidth, height: footerHeight },
        slotRects: [{ x: Math.round((canvasWidth - slotW) / 2), y: 530, width: slotW, height: slotH }],
      };
    }
    if (ratio === '4:5') {
      const slotW = Math.round(canvasWidth * 0.56);
      const slotH = Math.round(canvasHeight * 0.415);
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: headerHeight },
        footerRect: { x: 0, y: canvasHeight - footerHeight, width: canvasWidth, height: footerHeight },
        slotRects: [{ x: Math.round((canvasWidth - slotW) / 2), y: 424, width: slotW, height: slotH }],
      };
    }
    // 1:1
    const slotW = Math.round(canvasWidth * 0.51);
    const slotH = Math.round(canvasHeight * 0.42);
    return {
      headerRect: { x: 0, y: 0, width: canvasWidth, height: headerHeight },
      footerRect: { x: 0, y: canvasHeight - footerHeight, width: canvasWidth, height: footerHeight },
      slotRects: [{ x: Math.round((canvasWidth - slotW) / 2), y: 356, width: slotW, height: slotH }],
    };
  }

  if (slotCount === 2) {
    if (templateId === 'dual_royal_navy_silk') {
      const outerPad = isBanner ? 36 : 48;
      const gap = isBanner ? 20 : 26;
      const mediaW = canvasWidth - outerPad * 2;
      const mediaH = canvasHeight - headerHeight - footerHeight - (isBanner ? 22 : 32);
      const colW = (mediaW - gap) / 2;
      const mediaY = headerHeight + (isBanner ? 10 : 16);
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: headerHeight },
        footerRect: { x: 0, y: canvasHeight - footerHeight, width: canvasWidth, height: footerHeight },
        slotRects: [
          { x: outerPad, y: mediaY, width: colW, height: mediaH },
          { x: outerPad + colW + gap, y: mediaY, width: colW, height: mediaH },
        ],
      };
    }
    if (
      templateId === 'royal_navy_silk_exact' ||
      templateId === 'triptych_royal_navy_silk' ||
      templateId === 'triptych_asymmetric_royal_navy' ||
      templateId === 'quad_royal_navy_silk'
    ) {
      const headerH = headerHeight;
      const footerH = footerHeight;
      const outerPad = isBanner ? 36 : 48;
      const gap = isBanner ? 14 : 18;
      const mediaY = headerH + (isBanner ? 8 : 14);
      const mediaH = canvasHeight - headerH - footerH - (isBanner ? 18 : 28);
      const mediaW = canvasWidth - outerPad * 2;

      if (templateId === 'triptych_royal_navy_silk' || templateId === 'triptych_asymmetric_royal_navy') {
        const leftW = Math.round((mediaW - gap) * 0.42);
        const rightW = mediaW - gap - leftW;
        const halfH = (mediaH - gap) / 2;
        return {
          headerRect: { x: 0, y: 0, width: canvasWidth, height: headerH },
          footerRect: { x: 0, y: canvasHeight - footerH, width: canvasWidth, height: footerH },
          slotRects: [
            { x: outerPad, y: mediaY, width: leftW, height: halfH },
            { x: outerPad, y: mediaY + halfH + gap, width: leftW, height: halfH },
            { x: outerPad + leftW + gap, y: mediaY, width: rightW, height: mediaH },
          ],
        };
      }

      if (templateId === 'quad_royal_navy_silk') {
        if (isBanner) {
          const colW = (mediaW - gap * 3) / 4;
          return {
            headerRect: { x: 0, y: 0, width: canvasWidth, height: headerH },
            footerRect: { x: 0, y: canvasHeight - footerH, width: canvasWidth, height: footerH },
            slotRects: [0, 1, 2, 3].map((idx) => ({
              x: outerPad + idx * (colW + gap),
              y: mediaY,
              width: colW,
              height: mediaH,
            })),
          };
        }
        const cellW = (mediaW - gap) / 2;
        const cellH = (mediaH - gap) / 2;
        return {
          headerRect: { x: 0, y: 0, width: canvasWidth, height: headerH },
          footerRect: { x: 0, y: canvasHeight - footerH, width: canvasWidth, height: footerH },
          slotRects: [
            { x: outerPad, y: mediaY, width: cellW, height: cellH },
            { x: outerPad + cellW + gap, y: mediaY, width: cellW, height: cellH },
            { x: outerPad, y: mediaY + cellH + gap, width: cellW, height: cellH },
            { x: outerPad + cellW + gap, y: mediaY + cellH + gap, width: cellW, height: cellH },
          ],
        };
      }

      const colW = (mediaW - gap) / 2;
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: headerH },
        footerRect: { x: 0, y: canvasHeight - footerH, width: canvasWidth, height: footerH },
        slotRects: [
          { x: outerPad, y: mediaY, width: colW, height: mediaH },
          { x: outerPad + colW + gap, y: mediaY, width: colW, height: mediaH },
        ],
      };
    }
    if (templateId === 'minimal_luxe_gold') {
      const outerPad = isBanner ? 18 : 24;
      const footerBandH = isBanner ? 90 : isStory ? 128 : 108;
      const innerPad = 14;
      const mediaX = outerPad + innerPad;
      const mediaY = outerPad + innerPad;
      const mediaW = canvasWidth - outerPad * 2 - innerPad * 2;
      const mediaH = canvasHeight - outerPad * 2 - innerPad - footerBandH;
      const gap = 10;
      const colW = (mediaW - gap) / 2;
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: 0 },
        footerRect: { x: 0, y: mediaY + mediaH, width: canvasWidth, height: footerBandH },
        slotRects: [
          { x: mediaX, y: mediaY, width: colW, height: mediaH },
          { x: mediaX + colW + gap, y: mediaY, width: colW, height: mediaH },
        ],
      };
    }
    if (templateId === 'minimal_silk_ivory' || templateId === 'minimal_arch_editorial') {
      const outerPad = isBanner ? 20 : 28;
      const footerBandH = isBanner ? 88 : isStory ? 128 : 108;
      const gap = templateId === 'minimal_arch_editorial' ? (isBanner ? 16 : 22) : (isBanner ? 14 : 18);
      const mediaW = canvasWidth - outerPad * 2;
      const mediaH = canvasHeight - outerPad - footerBandH;
      const colW = (mediaW - gap) / 2;
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: 0 },
        footerRect: { x: 0, y: outerPad + mediaH, width: canvasWidth, height: footerBandH },
        slotRects: [
          { x: outerPad, y: outerPad, width: colW, height: mediaH },
          { x: outerPad + colW + gap, y: outerPad, width: colW, height: mediaH },
        ],
      };
    }
    if (templateId === 'minimal_diagonal_prism') {
      const half = canvasWidth / 2;
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: 0 },
        footerRect: { x: 0, y: canvasHeight - 96, width: canvasWidth, height: 96 },
        slotRects: [
          { x: 0, y: 0, width: half, height: canvasHeight },
          { x: half, y: 0, width: half, height: canvasHeight },
        ],
      };
    }
    const base = calculateSideBySideBounds(canvasWidth, canvasHeight, headerHeight, footerHeight, 6);
    return {
      headerRect: base.headerRect,
      footerRect: base.footerRect,
      slotRects: [base.beforeRect, base.afterRect],
    };
  }

  if (slotCount === 3) {
    if (templateId === 'triptych_luxury_gold' || templateId === 'triptych_royal_navy_silk') {
      const safeHeaderH = Math.min(headerHeight, canvasHeight * 0.22);
      const safeFooterH = Math.min(footerHeight, canvasHeight * 0.2);
      const pad = isBanner ? 14 : 18;
      const gap = isBanner ? 8 : 10;
      const mediaY = safeHeaderH + pad;
      const mediaH = canvasHeight - safeHeaderH - safeFooterH - pad * 2;
      const mediaW = canvasWidth - pad * 2;

      if (isStory) {
        // On tall 9:16 stories: 2 top side-by-side + 1 large bottom hero (Before/Mid top, Final bottom)
        const topH = (mediaH - gap) * 0.44;
        const botH = mediaH - gap - topH;
        const halfW = (mediaW - gap) / 2;
        return {
          headerRect: { x: 0, y: 0, width: canvasWidth, height: safeHeaderH },
          footerRect: { x: 0, y: canvasHeight - safeFooterH, width: canvasWidth, height: safeFooterH },
          slotRects: [
            { x: pad, y: mediaY, width: halfW, height: topH },
            { x: pad + halfW + gap, y: mediaY, width: halfW, height: topH },
            { x: pad, y: mediaY + topH + gap, width: mediaW, height: botH },
          ],
        };
      }

      const colW = (mediaW - gap * 2) / 3;
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: safeHeaderH },
        footerRect: { x: 0, y: canvasHeight - safeFooterH, width: canvasWidth, height: safeFooterH },
        slotRects: [
          { x: pad, y: mediaY, width: colW, height: mediaH },
          { x: pad + colW + gap, y: mediaY, width: colW, height: mediaH },
          { x: pad + (colW + gap) * 2, y: mediaY, width: colW, height: mediaH },
        ],
      };
    }

    if (templateId === 'triptych_editorial_hero') {
      const outerPad = isBanner ? 18 : 24;
      const footerBandH = isBanner ? 90 : isStory ? 128 : 108;
      const gap = isBanner ? 10 : 14;
      const mediaW = canvasWidth - outerPad * 2;
      const mediaH = canvasHeight - outerPad - footerBandH;

      if (isBanner) {
        const colW = (mediaW - gap * 2) / 3;
        return {
          headerRect: { x: 0, y: 0, width: canvasWidth, height: 0 },
          footerRect: { x: 0, y: outerPad + mediaH, width: canvasWidth, height: footerBandH },
          slotRects: [
            { x: outerPad, y: outerPad, width: colW, height: mediaH },
            { x: outerPad + colW + gap, y: outerPad, width: colW, height: mediaH },
            { x: outerPad + (colW + gap) * 2, y: outerPad, width: colW, height: mediaH },
          ],
        };
      }

      if (isStory) {
        const topH = (mediaH - gap) * 0.42;
        const botH = mediaH - gap - topH;
        const halfW = (mediaW - gap) / 2;
        return {
          headerRect: { x: 0, y: 0, width: canvasWidth, height: 0 },
          footerRect: { x: 0, y: outerPad + mediaH, width: canvasWidth, height: footerBandH },
          slotRects: [
            { x: outerPad, y: outerPad, width: halfW, height: topH },
            { x: outerPad + halfW + gap, y: outerPad, width: halfW, height: topH },
            { x: outerPad, y: outerPad + topH + gap, width: mediaW, height: botH },
          ],
        };
      }

      // Square 1:1 / Portrait 4:5 -> 2 stacked on left (44%), 1 large hero on right (56%)
      const leftW = Math.round((mediaW - gap) * 0.44);
      const rightW = mediaW - gap - leftW;
      const halfH = (mediaH - gap) / 2;
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: 0 },
        footerRect: { x: 0, y: outerPad + mediaH, width: canvasWidth, height: footerBandH },
        slotRects: [
          { x: outerPad, y: outerPad, width: leftW, height: halfH },
          { x: outerPad, y: outerPad + halfH + gap, width: leftW, height: halfH },
          { x: outerPad + leftW + gap, y: outerPad, width: rightW, height: mediaH },
        ],
      };
    }

    // triptych_silk_ivory
    const outerPad = isBanner ? 20 : 26;
    const footerBandH = isBanner ? 86 : isStory ? 126 : 106;
    const gap = isBanner ? 12 : 16;
    const mediaW = canvasWidth - outerPad * 2;
    const mediaH = canvasHeight - outerPad - footerBandH;
    if (isStory) {
      const rowH = (mediaH - gap * 2) / 3;
      return {
        headerRect: { x: 0, y: 0, width: canvasWidth, height: 0 },
        footerRect: { x: 0, y: outerPad + mediaH, width: canvasWidth, height: footerBandH },
        slotRects: [
          { x: outerPad, y: outerPad, width: mediaW, height: rowH },
          { x: outerPad, y: outerPad + rowH + gap, width: mediaW, height: rowH },
          { x: outerPad, y: outerPad + (rowH + gap) * 2, width: mediaW, height: rowH },
        ],
      };
    }
    const colW = (mediaW - gap * 2) / 3;
    return {
      headerRect: { x: 0, y: 0, width: canvasWidth, height: 0 },
      footerRect: { x: 0, y: outerPad + mediaH, width: canvasWidth, height: footerBandH },
      slotRects: [
        { x: outerPad, y: outerPad, width: colW, height: mediaH },
        { x: outerPad + colW + gap, y: outerPad, width: colW, height: mediaH },
        { x: outerPad + (colW + gap) * 2, y: outerPad, width: colW, height: mediaH },
      ],
    };
  }

  // slotCount === 4
  const isMinimal4 = isMinimalOnlyTemplate(templateId);
  const safeHeaderH = isMinimal4 ? 0 : Math.min(headerHeight, canvasHeight * 0.22);
  const safeFooterH = isMinimal4
    ? isBanner
      ? 88
      : isStory
      ? 126
      : 106
    : Math.min(footerHeight, canvasHeight * 0.2);

  const outerPad = isMinimal4 ? (isBanner ? 18 : 24) : isBanner ? 12 : 16;
  const gap = isBanner ? 10 : 12;
  const mediaX = outerPad;
  const mediaY = safeHeaderH + outerPad;
  const mediaW = canvasWidth - outerPad * 2;
  const mediaH = canvasHeight - safeHeaderH - safeFooterH - outerPad * (isMinimal4 ? 1 : 2);

  // On wide banners (16:9 / 1.91:1), quad_clinical_strip renders a 4-column filmstrip cleanly
  if (isBanner && templateId === 'quad_clinical_strip') {
    const colW = (mediaW - gap * 3) / 4;
    return {
      headerRect: { x: 0, y: 0, width: canvasWidth, height: safeHeaderH },
      footerRect: { x: 0, y: canvasHeight - safeFooterH, width: canvasWidth, height: safeFooterH },
      slotRects: [0, 1, 2, 3].map((idx) => ({
        x: mediaX + idx * (colW + gap),
        y: mediaY,
        width: colW,
        height: mediaH,
      })),
    };
  }

  // Standard 2x2 grid for 4 slots
  const cellW = (mediaW - gap) / 2;
  const cellH = (mediaH - gap) / 2;
  return {
    headerRect: { x: 0, y: 0, width: canvasWidth, height: safeHeaderH },
    footerRect: { x: 0, y: canvasHeight - safeFooterH, width: canvasWidth, height: safeFooterH },
    slotRects: [
      { x: mediaX, y: mediaY, width: cellW, height: cellH },
      { x: mediaX + cellW + gap, y: mediaY, width: cellW, height: cellH },
      { x: mediaX, y: mediaY + cellH + gap, width: cellW, height: cellH },
      { x: mediaX + cellW + gap, y: mediaY + cellH + gap, width: cellW, height: cellH },
    ],
  };
}

/**
 * Finds which media slot contains canvas point (x, y); defaults to nearest or 0.
 */
export function hitTestSlotIndex(x: number, y: number, slotRects: RectBounds[]): number {
  for (let i = 0; i < slotRects.length; i++) {
    const r = slotRects[i];
    if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height) {
      return i;
    }
  }
  if (slotRects.length === 0) return 0;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < slotRects.length; i++) {
    const r = slotRects[i];
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    const dist = (x - cx) ** 2 + (y - cy) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Validates template layout safety
 */
export function isHorizontalLayout(ratio: FacebookRatio, _templateId: TemplateId): boolean {
  return ratio === '16:9' || ratio === '1.91:1' || ratio === '1:1' || ratio === '4:5' || ratio === '9:16';
}

/**
 * Computes canvas X coordinate based on desired horizontal text alignment
 */
export function getAlignedTextX(
  align: TextAlignOption | undefined,
  canvasWidth: number,
  paddingX: number
): number {
  if (align === 'center') return canvasWidth / 2;
  if (align === 'right') return canvasWidth - paddingX;
  return paddingX;
}

/**
 * Maps font selection to offline-safe serif / sans-serif font stacks
 */
export function resolveFontFamily(
  _font: TextFontFamily | undefined,
  _fallback: TextFontFamily = 'sans'
): string {
  return '"Plus Jakarta Sans", "Be Vietnam Pro", Montserrat, system-ui, -apple-system, sans-serif';
}

/**
 * Clamps scale and offsetX/offsetY adjustments safely within bounds
 */
export function clampImageAdjustments(
  patch: Partial<ImageAdjustments>,
  current: ImageAdjustments
): ImageAdjustments {
  const nextScale = patch.scale ?? current.scale;
  const nextOffsetX = patch.offsetX ?? current.offsetX;
  const nextOffsetY = patch.offsetY ?? current.offsetY;

  return {
    ...current,
    ...patch,
    scale: Math.min(2.5, Math.max(0.5, Number(nextScale.toFixed(2)))),
    offsetX: Math.round(Math.min(400, Math.max(-400, nextOffsetX))),
    offsetY: Math.round(Math.min(400, Math.max(-400, nextOffsetY))),
  };
}
