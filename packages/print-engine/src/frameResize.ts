import {
  MIN_PHOTO_FRAME_MM,
  rotateSheetVector,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';

type Frame = Pick<LayoutPlacement, 'xMm' | 'yMm' | 'widthMm' | 'heightMm'>;
type Sheet = Pick<SheetCanvasSpec, 'widthMm' | 'heightMm'>;

export const PHOTO_RESIZE_HANDLES = {
  nw: [-1, -1],
  n: [0, -1],
  ne: [1, -1],
  e: [1, 0],
  se: [1, 1],
  s: [0, 1],
  sw: [-1, 1],
  w: [-1, 0],
} as const;
export type PhotoResizeHandle = keyof typeof PHOTO_RESIZE_HANDLES;

function constrainSize(
  frame: Frame,
  requested: Sheet,
  max: Sheet,
  locked: boolean,
  targetAspectRatio?: number,
): Sheet {
  if (locked) {
    const ratio =
      targetAspectRatio && targetAspectRatio > 0
        ? targetAspectRatio
        : frame.widthMm / Math.max(MIN_PHOTO_FRAME_MM, frame.heightMm);
    const minW = Math.max(MIN_PHOTO_FRAME_MM, MIN_PHOTO_FRAME_MM * ratio);
    const maxW = Math.min(max.widthMm, max.heightMm * ratio);
    const widthMm = Math.min(maxW, Math.max(minW, requested.widthMm));
    return { widthMm, heightMm: widthMm / ratio };
  }
  return {
    widthMm: Math.min(max.widthMm, Math.max(MIN_PHOTO_FRAME_MM, requested.widthMm)),
    heightMm: Math.min(max.heightMm, Math.max(MIN_PHOTO_FRAME_MM, requested.heightMm)),
  };
}

export function sizePhotoFrame(
  frame: Frame,
  axis: keyof Sheet,
  mm: number,
  sheet: Sheet,
  locked: boolean,
  targetAspectRatio?: number,
): Sheet {
  const ratio =
    targetAspectRatio && targetAspectRatio > 0
      ? targetAspectRatio
      : frame.widthMm / Math.max(MIN_PHOTO_FRAME_MM, frame.heightMm);
  return constrainSize(
    frame,
    {
      widthMm: axis === 'widthMm' ? mm : locked ? mm * ratio : frame.widthMm,
      heightMm: axis === 'heightMm' ? mm : frame.heightMm,
    },
    sheet,
    locked,
    targetAspectRatio,
  );
}

export function dragPhotoFrame(
  frame: Frame,
  handle: PhotoResizeHandle,
  dxMm: number,
  dyMm: number,
  sheet: Sheet,
  locked: boolean,
): Frame {
  const [x, y] = PHOTO_RESIZE_HANDLES[handle];
  const right = frame.xMm + frame.widthMm;
  const bottom = frame.yMm + frame.heightMm;
  const centerX = frame.xMm + frame.widthMm / 2;
  const centerY = frame.yMm + frame.heightMm / 2;
  const max = {
    widthMm:
      x < 0
        ? right
        : x > 0
          ? sheet.widthMm - frame.xMm
          : 2 * Math.min(centerX, sheet.widthMm - centerX),
    heightMm:
      y < 0
        ? bottom
        : y > 0
          ? sheet.heightMm - frame.yMm
          : 2 * Math.min(centerY, sheet.heightMm - centerY),
  };
  const dw = x * dxMm;
  const dh = y * dyMm;
  const requested = {
    widthMm:
      frame.widthMm +
      (locked && y !== 0 && (x === 0 || Math.abs(dh) > Math.abs(dw))
        ? (dh * frame.widthMm) / frame.heightMm
        : dw),
    heightMm: frame.heightMm + dh,
  };
  const size = constrainSize(frame, requested, max, locked);
  return {
    ...size,
    xMm: x < 0 ? right - size.widthMm : x > 0 ? frame.xMm : centerX - size.widthMm / 2,
    yMm: y < 0 ? bottom - size.heightMm : y > 0 ? frame.yMm : centerY - size.heightMm / 2,
  };
}

/**
 * Resizes a rotated placement frame along its own local axes without clamping dimensions to paper size.
 */
export function dragTransformedPhotoFrame(
  frame: Frame,
  handle: PhotoResizeHandle,
  dxMm: number,
  dyMm: number,
  rotationDeg: number,
  locked: boolean,
  targetAspectRatio?: number,
): Frame {
  const [sx, sy] = PHOTO_RESIZE_HANDLES[handle];
  const local = rotateSheetVector(dxMm, dyMm, -rotationDeg);
  const dw = sx * local.x;
  const dh = sy * local.y;

  let widthMm: number;
  let heightMm: number;
  if (locked) {
    const ratio =
      targetAspectRatio && targetAspectRatio > 0
        ? targetAspectRatio
        : frame.widthMm / Math.max(MIN_PHOTO_FRAME_MM, frame.heightMm);
    const scaleW = (frame.widthMm + dw) / frame.widthMm;
    const scaleH = (frame.heightMm + dh) / frame.heightMm;
    const rawScale =
      sy !== 0 && (sx === 0 || Math.abs(dh) > Math.abs(dw) / ratio) ? scaleH : scaleW;
    const minW = Math.max(MIN_PHOTO_FRAME_MM, MIN_PHOTO_FRAME_MM * ratio);
    const maxW = Math.min(1000, 1000 * ratio);
    widthMm = Math.min(maxW, Math.max(minW, frame.widthMm * rawScale));
    heightMm = widthMm / ratio;
  } else {
    widthMm = Math.min(1000, Math.max(MIN_PHOTO_FRAME_MM, frame.widthMm + dw));
    heightMm = Math.min(1000, Math.max(MIN_PHOTO_FRAME_MM, frame.heightMm + dh));
  }

  const localShiftX = (sx * (widthMm - frame.widthMm)) / 2;
  const localShiftY = (sy * (heightMm - frame.heightMm)) / 2;
  const shift = rotateSheetVector(localShiftX, localShiftY, rotationDeg);
  const cx = frame.xMm + frame.widthMm / 2 + shift.x;
  const cy = frame.yMm + frame.heightMm / 2 + shift.y;
  return {
    xMm: Number(Math.min(1500, Math.max(-500, cx - widthMm / 2)).toFixed(2)),
    yMm: Number(Math.min(1500, Math.max(-500, cy - heightMm / 2)).toFixed(2)),
    widthMm: Number(widthMm.toFixed(2)),
    heightMm: Number(heightMm.toFixed(2)),
  };
}
