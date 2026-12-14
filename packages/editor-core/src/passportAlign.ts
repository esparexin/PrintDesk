import { getPassportBiometricStandard, type NormalizedCropRect } from '@printdesk/contracts';

export interface NormalizedFaceDetection {
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
  leftEye?: { x: number; y: number } | undefined;
  rightEye?: { x: number; y: number } | undefined;
}

export interface PassportAlignmentSuggestion {
  crop: NormalizedCropRect;
  rotationDeg: number;
  recommendedZoom: number;
  facesCount: number;
  selectedFaceIndex: number;
  standardName: string;
  advisory: string | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function assertPositiveFinite(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive finite number.`);
  }
}

/**
 * Computes the exact trigonometric minimum uniform zoom ensuring a rotated rectangle
 * fills its target bounding box from corner to corner without blank corner triangles.
 */
export function computeMinimumRotationCoverZoom(
  rotationDeg: number,
  width: number,
  height: number,
): number {
  if (typeof rotationDeg !== 'number' || !Number.isFinite(rotationDeg)) {
    throw new Error('rotationDeg must be a finite number.');
  }
  assertPositiveFinite(width, 'width');
  assertPositiveFinite(height, 'height');
  const normDeg = Math.abs(((rotationDeg % 360) + 360) % 360);
  const acuteDeg = Math.min(normDeg, 360 - normDeg);
  const foldedDeg = acuteDeg > 90 ? Math.abs(180 - acuteDeg) : acuteDeg;
  if (foldedDeg < 1e-6) return 1;
  const rad = (foldedDeg * Math.PI) / 180;
  const aspect = Math.max(width / height, height / width);
  const raw = Math.cos(rad) + aspect * Math.sin(rad) + 0.004;
  return clamp(Math.ceil(raw * 1000) / 1000, 1, 8);
}

function computeEyeStraightenDeg(face: NormalizedFaceDetection, imageRatio: number): number {
  if (!face.leftEye || !face.rightEye) return 0;
  if (
    !Number.isFinite(face.leftEye.x) ||
    !Number.isFinite(face.leftEye.y) ||
    !Number.isFinite(face.rightEye.x) ||
    !Number.isFinite(face.rightEye.y)
  ) {
    return 0;
  }
  // Sort horizontally so dx is always positive regardless of anatomical vs viewer-space ordering.
  const [viewerLeft, viewerRight] =
    face.leftEye.x <= face.rightEye.x
      ? [face.leftEye, face.rightEye]
      : [face.rightEye, face.leftEye];
  const dx = (viewerRight.x - viewerLeft.x) * imageRatio;
  const dy = viewerRight.y - viewerLeft.y;
  if (dx < 0.01) return 0;
  const angleDeg = (-Math.atan2(dy, dx) * 180) / Math.PI;
  if (Math.abs(angleDeg) < 1.2) return 0;
  return clamp(Math.round(angleDeg), -15, 15);
}

export function filterSortedValidFaces(
  faces: readonly NormalizedFaceDetection[],
  orderBy: 'area' | 'x' = 'area',
): NormalizedFaceDetection[] {
  return [...faces]
    .filter(
      (f) =>
        f &&
        Number.isFinite(f.x) &&
        Number.isFinite(f.y) &&
        Number.isFinite(f.width) &&
        Number.isFinite(f.height) &&
        f.width > 0 &&
        f.height > 0,
    )
    .sort((a, b) =>
      orderBy === 'x'
        ? a.x - b.x || b.width * b.height - a.width * a.height
        : b.width * b.height - a.width * a.height,
    );
}

/**
 * Computes an ICAO/US/Stamp passport crop suggestion and gentle head-leveling angle around the chosen face.
 * Uses centralized biometric standards from @printdesk/contracts and surfaces multi-face counts explicitly.
 */
export function computePassportFaceAlignment(input: {
  faces: readonly NormalizedFaceDetection[];
  imageWidth: number;
  imageHeight: number;
  targetWidthMm: number;
  targetHeightMm: number;
  presetId: string;
  faceIndex?: number;
}): PassportAlignmentSuggestion | null {
  if (!input || !Array.isArray(input.faces)) {
    throw new Error('faces array is required for passport alignment.');
  }
  assertPositiveFinite(input.imageWidth, 'imageWidth');
  assertPositiveFinite(input.imageHeight, 'imageHeight');
  assertPositiveFinite(input.targetWidthMm, 'targetWidthMm');
  assertPositiveFinite(input.targetHeightMm, 'targetHeightMm');
  if (typeof input.presetId !== 'string' || input.presetId.trim().length === 0) {
    throw new Error('presetId is required for passport alignment.');
  }

  const sortedFaces = filterSortedValidFaces(input.faces);
  if (sortedFaces.length === 0) return null;

  const validFaces = sortedFaces;
  const selectedFaceIndex =
    input.faceIndex !== undefined && input.faceIndex >= 0 && input.faceIndex < sortedFaces.length
      ? input.faceIndex
      : 0;
  const primary = sortedFaces[selectedFaceIndex]!;
  const std = getPassportBiometricStandard(input.presetId.trim());
  const imageRatio = input.imageWidth / input.imageHeight;
  const physicalRatio = input.targetWidthMm / input.targetHeightMm;
  const normRatio = physicalRatio / imageRatio;

  // Convert BlazeFace tight forehead-to-chin box into crown-to-chin biometric head height.
  const crownToChin = primary.height * std.blazeFaceToCrownMultiplier;
  const desiredCropH = clamp(crownToChin / std.targetHeadHeightRatio, 0.2, 1);
  let cropW = desiredCropH * normRatio;
  let cropH = desiredCropH;
  if (cropW > 1) {
    cropW = 1;
    cropH = clamp(cropW / normRatio, 0.02, 1);
    cropW = clamp(cropH * normRatio, 0.02, 1);
  }
  if (cropH > 1) {
    cropH = 1;
    cropW = clamp(cropH * normRatio, 0.02, 1);
    cropH = clamp(cropW / normRatio, 0.02, 1);
  }

  const faceCenterX = primary.x + primary.width / 2;
  const eyeCenterY =
    primary.leftEye &&
    primary.rightEye &&
    Number.isFinite(primary.leftEye.y) &&
    Number.isFinite(primary.rightEye.y)
      ? (primary.leftEye.y + primary.rightEye.y) / 2
      : primary.y + primary.height * 0.38;

  const rawX = faceCenterX - cropW / 2;
  const rawY = eyeCenterY - cropH * std.eyeFromTopRatio;
  const x = Number(clamp(rawX, 0, Math.min(0.98, Math.max(0, 1 - cropW))).toFixed(6));
  const y = Number(clamp(rawY, 0, Math.min(0.98, Math.max(0, 1 - cropH))).toFixed(6));

  const notes: string[] = [];
  if (validFaces.length > 1) {
    notes.push(`${validFaces.length} faces found; select the intended person if needed.`);
  }
  if (rawY < 0) {
    notes.push('Limited headroom above hair; review top crop edge.');
  }
  if (primary.score > 0 && primary.score < 0.6) {
    notes.push('Low detection confidence; verify crop manually.');
  }

  const rotationDeg = computeEyeStraightenDeg(primary, imageRatio);
  const recommendedZoom = computeMinimumRotationCoverZoom(
    rotationDeg,
    input.targetWidthMm,
    input.targetHeightMm,
  );

  return {
    crop: {
      x,
      y,
      width: Number(cropW.toFixed(6)),
      height: Number(cropH.toFixed(6)),
      aspectLocked: true,
      targetAspectRatio: physicalRatio,
      presetId: input.presetId.trim(),
    },
    rotationDeg,
    recommendedZoom,
    facesCount: validFaces.length,
    selectedFaceIndex,
    standardName: std.standardName,
    advisory: notes.length > 0 ? notes.join(' ') : null,
  };
}
