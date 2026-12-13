import type { NormalizedCropRect } from '@printdesk/contracts';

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
  advisory: string | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function computeEyeStraightenDeg(face: NormalizedFaceDetection, imageRatio: number): number {
  if (!face.leftEye || !face.rightEye) return 0;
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

/**
 * Computes an ICAO/passport crop suggestion and gentle head-leveling angle around the primary face.
 * Always preserves physical output aspect ratio and never scales facial proportions non-uniformly.
 */
export function computePassportFaceAlignment(input: {
  faces: readonly NormalizedFaceDetection[];
  imageWidth: number;
  imageHeight: number;
  targetWidthMm: number;
  targetHeightMm: number;
  presetId: string;
}): PassportAlignmentSuggestion | null {
  if (input.faces.length === 0) return null;
  const primary = [...input.faces].sort((a, b) => b.width * b.height - a.width * a.height)[0]!;
  const safeImgW = Math.max(1, input.imageWidth);
  const safeImgH = Math.max(1, input.imageHeight);
  const imageRatio = safeImgW / safeImgH;
  const physicalRatio = Math.max(0.1, input.targetWidthMm) / Math.max(0.1, input.targetHeightMm);
  const normRatio = physicalRatio / imageRatio;

  // Head + shoulder framing: face height occupies ~44%–52% of crop height with crown headroom above.
  const desiredCropH = clamp(primary.height / 0.48, 0.25, 1);
  let cropW = desiredCropH * normRatio;
  let cropH = desiredCropH;
  if (cropW > 1) {
    cropW = 1;
    cropH = clamp(cropW / normRatio, 0.05, 1);
  }
  if (cropH > 1) {
    cropH = 1;
    cropW = clamp(cropH * normRatio, 0.05, 1);
  }

  const faceCenterX = primary.x + primary.width / 2;
  const eyeCenterY =
    primary.leftEye && primary.rightEye
      ? (primary.leftEye.y + primary.rightEye.y) / 2
      : primary.y + primary.height * 0.38;

  const rawX = faceCenterX - cropW / 2;
  const rawY = eyeCenterY - cropH * 0.42;
  const x = Number(clamp(rawX, 0, Math.max(0, 1 - cropW)).toFixed(6));
  const y = Number(clamp(rawY, 0, Math.max(0, 1 - cropH)).toFixed(6));

  const notes: string[] = [];
  if (input.faces.length > 1) {
    notes.push(`${input.faces.length} faces found; aligned to the primary face.`);
  }
  if (rawY < 0) {
    notes.push('Limited headroom above hair; review top crop edge.');
  }
  if (primary.score > 0 && primary.score < 0.6) {
    notes.push('Low detection confidence; verify crop manually.');
  }

  const rotationDeg = computeEyeStraightenDeg(primary, imageRatio);
  const rad = (Math.abs(rotationDeg) * Math.PI) / 180;
  const recommendedZoom =
    rotationDeg === 0 ? 1 : Number(clamp(1 + Math.sin(rad) * 1.25, 1, 1.35).toFixed(2));

  return {
    crop: {
      x,
      y,
      width: Number(cropW.toFixed(6)),
      height: Number(cropH.toFixed(6)),
      aspectLocked: true,
      targetAspectRatio: physicalRatio,
      presetId: input.presetId,
    },
    rotationDeg,
    recommendedZoom,
    advisory: notes.length > 0 ? notes.join(' ') : null,
  };
}
