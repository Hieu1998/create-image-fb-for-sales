import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES } from '../data/templates';
import {
  getDimensionsForRatio,
  calculateSideBySideBounds,
  calculateTopBottomBounds,
  formatPhoneNumber,
  truncateText,
  isHorizontalLayout,
  isMinimalOnlyTemplate,
  getTemplateLayoutConfig,
  getTemplateSlotCount,
  calculateMultiSlotBounds,
  hitTestSlotIndex,
  getAlignedTextX,
  resolveFontFamily,
  clampImageAdjustments,
} from './templateHelpers';

test('getDimensionsForRatio returns standard Facebook dimensions', () => {
  const square = getDimensionsForRatio('1:1');
  assert.equal(square.width, 1080);
  assert.equal(square.height, 1080);

  const portrait = getDimensionsForRatio('4:5');
  assert.equal(portrait.width, 1080);
  assert.equal(portrait.height, 1350);

  const story = getDimensionsForRatio('9:16');
  assert.equal(story.width, 1080);
  assert.equal(story.height, 1920);

  const banner = getDimensionsForRatio('1.91:1');
  assert.equal(banner.width, 1200);
  assert.equal(banner.height, 630);
});

test('calculateSideBySideBounds divides content space symmetrically without overlap', () => {
  const bounds = calculateSideBySideBounds(1080, 1080, 160, 140, 10);
  
  assert.equal(bounds.headerRect.x, 0);
  assert.equal(bounds.headerRect.width, 1080);
  assert.equal(bounds.headerRect.height, 160);

  assert.equal(bounds.beforeRect.x, 0);
  assert.equal(bounds.beforeRect.y, 160);
  assert.equal(bounds.beforeRect.width, (1080 - 10) / 2);

  assert.equal(bounds.afterRect.x, (1080 - 10) / 2 + 10);
  assert.equal(bounds.afterRect.width, (1080 - 10) / 2);

  // Total width matches
  assert.equal(bounds.beforeRect.width + 10 + bounds.afterRect.width, 1080);

  // Heights fit within total height
  const contentHeight = 1080 - 160 - 140;
  assert.equal(bounds.beforeRect.height, contentHeight);
  assert.equal(bounds.afterRect.height, contentHeight);
  assert.equal(bounds.footerRect.height, 140);
  assert.equal(bounds.headerRect.height + contentHeight + bounds.footerRect.height, 1080);
});

test('calculateTopBottomBounds splits vertically with correct heights', () => {
  const bounds = calculateTopBottomBounds(1080, 1350, 150, 130, 8);
  const contentHeight = 1350 - 150 - 130;
  const halfH = (contentHeight - 8) / 2;

  assert.equal(bounds.beforeRect.height, halfH);
  assert.equal(bounds.afterRect.height, halfH);
  assert.equal(bounds.beforeRect.width, 1080);
  assert.equal(bounds.afterRect.width, 1080);
});

test('formatPhoneNumber formats 10 digit Vietnamese numbers nicely', () => {
  assert.equal(formatPhoneNumber('0988123456'), '0988.123.456');
  assert.equal(formatPhoneNumber('0912 345 678'), '0912.345.678');
  assert.equal(formatPhoneNumber(''), '');
});

test('truncateText handles strings correctly', () => {
  assert.equal(truncateText('Bệnh viện thẩm mỹ', 10), 'Bệnh viện…');
  assert.equal(truncateText('Ngắn', 10), 'Ngắn');
});

test('TEMPLATES keeps single_royal_navy_silk, dual_royal_navy_silk, royal_navy_silk_exact, and other templates', () => {
  const ids = TEMPLATES.map((t) => t.id);
  assert.deepEqual(ids, [
    'luxury_gold',
    'single_royal_navy_silk',
    'dual_royal_navy_silk',
    'royal_navy_silk_exact',
    'diagonal_split',
    'minimal_consult',
    'minimal_luxe_gold',
    'minimal_silk_ivory',
    'minimal_diagonal_prism',
    'minimal_arch_editorial',
    'triptych_luxury_gold',
    'triptych_editorial_hero',
    'triptych_silk_ivory',
    'quad_luxury_gold',
    'quad_minimal_zalo',
    'quad_clinical_strip',
    'triptych_royal_navy_silk',
    'triptych_asymmetric_royal_navy',
    'quad_royal_navy_silk',
  ]);
  assert.equal(TEMPLATES.length, 19);
});

test('getTemplateSlotCount returns 1, 2, 3, or 4 accurately across all templates', () => {
  assert.equal(getTemplateSlotCount('single_royal_navy_silk'), 1);
  assert.equal(getTemplateSlotCount('dual_royal_navy_silk'), 2);
  assert.equal(getTemplateSlotCount('royal_navy_silk_exact'), 2);
  assert.equal(getTemplateSlotCount('luxury_gold'), 2);
  assert.equal(getTemplateSlotCount('minimal_consult'), 2);
  assert.equal(getTemplateSlotCount('triptych_luxury_gold'), 3);
  assert.equal(getTemplateSlotCount('triptych_editorial_hero'), 3);
  assert.equal(getTemplateSlotCount('triptych_silk_ivory'), 3);
  assert.equal(getTemplateSlotCount('triptych_royal_navy_silk'), 3);
  assert.equal(getTemplateSlotCount('triptych_asymmetric_royal_navy'), 3);
  assert.equal(getTemplateSlotCount('quad_luxury_gold'), 4);
  assert.equal(getTemplateSlotCount('quad_minimal_zalo'), 4);
  assert.equal(getTemplateSlotCount('quad_clinical_strip'), 4);
  assert.equal(getTemplateSlotCount('quad_royal_navy_silk'), 4);
});

test('isMinimalOnlyTemplate and getTemplateLayoutConfig distinguish full vs Ảnh + Zalo templates', () => {
  assert.equal(isMinimalOnlyTemplate('single_royal_navy_silk'), false);
  assert.equal(isMinimalOnlyTemplate('luxury_gold'), false);
  assert.equal(isMinimalOnlyTemplate('diagonal_split'), false);
  assert.equal(isMinimalOnlyTemplate('triptych_luxury_gold'), false);
  assert.equal(isMinimalOnlyTemplate('quad_luxury_gold'), false);
  assert.equal(isMinimalOnlyTemplate('minimal_consult'), true);
  assert.equal(isMinimalOnlyTemplate('minimal_luxe_gold'), true);
  assert.equal(isMinimalOnlyTemplate('minimal_silk_ivory'), true);
  assert.equal(isMinimalOnlyTemplate('minimal_diagonal_prism'), true);
  assert.equal(isMinimalOnlyTemplate('minimal_arch_editorial'), true);
  assert.equal(isMinimalOnlyTemplate('triptych_editorial_hero'), true);
  assert.equal(isMinimalOnlyTemplate('triptych_silk_ivory'), true);
  assert.equal(isMinimalOnlyTemplate('quad_minimal_zalo'), true);
  assert.equal(isMinimalOnlyTemplate('quad_clinical_strip'), true);

  assert.equal(isHorizontalLayout('1:1', 'luxury_gold'), true);

  const goldLayout = getTemplateLayoutConfig('luxury_gold', '1:1');
  assert.equal(goldLayout.headerHeight, 160);
  assert.equal(goldLayout.footerHeight, 205);

  const singleLayout = getTemplateLayoutConfig('single_royal_navy_silk', '4:5');
  assert.equal(singleLayout.headerHeight, 114);
  assert.equal(singleLayout.footerHeight, 108);

  const archLayout = getTemplateLayoutConfig('minimal_arch_editorial', '4:5');
  assert.equal(archLayout.headerHeight, 0);
  assert.equal(archLayout.footerHeight, 112);

  const prismLayout = getTemplateLayoutConfig('minimal_diagonal_prism', '9:16');
  assert.equal(prismLayout.headerHeight, 0);
  assert.equal(prismLayout.footerHeight, 0);
  assert.equal(prismLayout.fullBleedMedia, true);
});

test('calculateMultiSlotBounds yields non-overlapping in-bounds rectangles for 1, 3, and 4 slots', () => {
  const ratios = ['1:1', '4:5', '9:16', '16:9', '1.91:1'] as const;
  const templates = [
    'single_royal_navy_silk',
    'triptych_luxury_gold',
    'triptych_editorial_hero',
    'triptych_silk_ivory',
    'quad_luxury_gold',
    'quad_minimal_zalo',
    'quad_clinical_strip',
  ] as const;

  for (const tpl of templates) {
    const expectedCount = getTemplateSlotCount(tpl);
    for (const ratio of ratios) {
      const dim = getDimensionsForRatio(ratio);
      const bounds = calculateMultiSlotBounds(tpl, ratio, dim.width, dim.height);
      assert.equal(bounds.slotRects.length, expectedCount);

      for (let i = 0; i < bounds.slotRects.length; i++) {
        const a = bounds.slotRects[i];
        assert.ok(a.width > 50, `${tpl} ${ratio} slot ${i} width positive`);
        assert.ok(a.height > 50, `${tpl} ${ratio} slot ${i} height positive`);
        assert.ok(a.x >= 0 && a.x + a.width <= dim.width + 0.5);
        assert.ok(a.y >= 0 && a.y + a.height <= dim.height + 0.5);

        for (let j = i + 1; j < bounds.slotRects.length; j++) {
          const b = bounds.slotRects[j];
          const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
          const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
          assert.equal(overlapX && overlapY, false, `${tpl} ${ratio} slots ${i} & ${j} must not overlap`);
        }
      }
    }
  }
});

test('hitTestSlotIndex selects exact rect or nearest slot center', () => {
  const bounds = calculateMultiSlotBounds('quad_minimal_zalo', '1:1', 1080, 1080);
  const r0 = bounds.slotRects[0];
  const r3 = bounds.slotRects[3];
  assert.equal(hitTestSlotIndex(r0.x + r0.width / 2, r0.y + r0.height / 2, bounds.slotRects), 0);
  assert.equal(hitTestSlotIndex(r3.x + r3.width / 2, r3.y + r3.height / 2, bounds.slotRects), 3);
});

test('calculateSideBySideBounds supports headerless minimal_consult layout', () => {
  const bounds = calculateSideBySideBounds(1080, 1080, 0, 112, 6);
  assert.equal(bounds.headerRect.height, 0);
  assert.equal(bounds.beforeRect.y, 0);
  assert.equal(bounds.afterRect.y, 0);
  assert.equal(bounds.beforeRect.height, 1080 - 112);
  assert.equal(bounds.footerRect.height, 112);
  assert.equal(bounds.footerRect.y, 1080 - 112);
});

test('getAlignedTextX computes X coordinate for left, center, right alignments', () => {
  assert.equal(getAlignedTextX('left', 1080, 45), 45);
  assert.equal(getAlignedTextX(undefined, 1080, 45), 45);
  assert.equal(getAlignedTextX('center', 1080, 45), 540);
  assert.equal(getAlignedTextX('right', 1080, 45), 1035);
});

test('resolveFontFamily returns clean modern sans-serif font stack exclusively as requested', () => {
  assert.ok(resolveFontFamily('serif').includes('Plus Jakarta Sans'));
  assert.ok(resolveFontFamily('sans').includes('Plus Jakarta Sans'));
  assert.ok(resolveFontFamily('sans').includes('Be Vietnam Pro'));
  assert.ok(resolveFontFamily(undefined).includes('Plus Jakarta Sans'));
});

test('clampImageAdjustments enforces zoom and offset bounds safely', () => {
  const base = {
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
    privacyBar: { enabled: false, type: 'black_bar' as const, yPercent: 36, heightPercent: 8 },
  };
  const maxed = clampImageAdjustments({ scale: 5, offsetX: 999, offsetY: -999 }, base);
  assert.equal(maxed.scale, 2.5);
  assert.equal(maxed.offsetX, 400);
  assert.equal(maxed.offsetY, -400);

  const minned = clampImageAdjustments({ scale: 0.1, offsetX: -50.6 }, base);
  assert.equal(minned.scale, 0.5);
  assert.equal(minned.offsetX, -51);
});
