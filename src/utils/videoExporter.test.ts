import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeExportDurationSec,
  describeVideoTrimStatus,
  getCandidateVideoFormats,
  getSupportedVideoFormat,
} from './videoExporter';

test('getCandidateVideoFormats excludes audio codecs and appends browser default fallback', () => {
  const allSupported = getCandidateVideoFormats(() => true, false);
  assert.ok(allSupported.length >= 5);
  for (const fmt of allSupported) {
    assert.equal(
      fmt.mimeType.includes('mp4a'),
      false,
      `Video-only canvas stream candidate must not specify audio codec: ${fmt.mimeType}`
    );
  }

  const withFallback = getCandidateVideoFormats(() => false, true);
  assert.equal(withFallback.length, 1);
  assert.equal(withFallback[0].mimeType, '');
  assert.equal(withFallback[0].extension, 'webm');
});

test('getSupportedVideoFormat prioritizes MP4 codecs then falls back to WebM', () => {
  const mp4Preferred = getSupportedVideoFormat((mime) => mime === 'video/mp4');
  assert.ok(mp4Preferred);
  assert.equal(mp4Preferred.extension, 'mp4');
  assert.equal(mp4Preferred.mimeType, 'video/mp4');

  const vp9Fallback = getSupportedVideoFormat((mime) => mime === 'video/webm;codecs=vp9');
  assert.ok(vp9Fallback);
  assert.equal(vp9Fallback.extension, 'webm');
  assert.equal(vp9Fallback.mimeType, 'video/webm;codecs=vp9');

  const vp8Fallback = getSupportedVideoFormat((mime) => mime === 'video/webm;codecs=vp8');
  assert.ok(vp8Fallback);
  assert.equal(vp8Fallback.extension, 'webm');

  const noneSupported = getSupportedVideoFormat(() => false);
  assert.equal(noneSupported, null);
});

test('computeExportDurationSec preserves 25s+ original durations up to 180s and clamps manual inputs', () => {
  assert.equal(computeExportDurationSec([], 'auto'), 6);
  assert.equal(computeExportDurationSec([0, NaN], 'auto'), 6);
  assert.equal(computeExportDurationSec([2.1], 'auto'), 3);
  assert.equal(computeExportDurationSec([4.2, 8.6], 'auto'), 9);
  assert.equal(computeExportDurationSec([25], 'auto'), 25);
  assert.equal(computeExportDurationSec([25.03], 'auto'), 25);
  assert.equal(computeExportDurationSec([45], 'auto'), 45);
  assert.equal(computeExportDurationSec([240], 'auto'), 180);

  // Manual override clamps cleanly within [2, 180]
  assert.equal(computeExportDurationSec([25], 12), 12);
  assert.equal(computeExportDurationSec([25], 1), 2);
  assert.equal(computeExportDurationSec([25], 300), 180);
});

test('describeVideoTrimStatus accurately classifies full, trim, loop, and static exports', () => {
  const full = describeVideoTrimStatus([25], 25);
  assert.equal(full.mode, 'full');
  assert.equal(full.sourceSec, 25);
  assert.match(full.message, /25s/);

  const trim = describeVideoTrimStatus([25], 10);
  assert.equal(trim.mode, 'trim');
  assert.equal(trim.sourceSec, 25);
  assert.equal(trim.targetSec, 10);
  assert.match(trim.message, /Cắt chuẩn 10s/);

  const loop = describeVideoTrimStatus([8], 15);
  assert.equal(loop.mode, 'loop');
  assert.equal(loop.sourceSec, 8);
  assert.equal(loop.targetSec, 15);

  const staticStatus = describeVideoTrimStatus([], 5);
  assert.equal(staticStatus.mode, 'static');
  assert.equal(staticStatus.targetSec, 5);
});
