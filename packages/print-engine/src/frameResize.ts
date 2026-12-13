import {
  MIN_PHOTO_FRAME_MM,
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

function constrainSize(frame: Frame, requested: Sheet, max: Sheet, locked: boolean): Sheet {
  if (locked) {
    const scale = Math.min(
      max.widthMm / frame.widthMm,
      max.heightMm / frame.heightMm,
      Math.max(
        MIN_PHOTO_FRAME_MM / Math.min(frame.widthMm, frame.heightMm),
        requested.widthMm / frame.widthMm,
      ),
    );
    return { widthMm: frame.widthMm * scale, heightMm: frame.heightMm * scale };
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
): Sheet {
  return constrainSize(
    frame,
    {
      widthMm:
        axis === 'widthMm' ? mm : locked ? (mm / frame.heightMm) * frame.widthMm : frame.widthMm,
      heightMm: axis === 'heightMm' ? mm : frame.heightMm,
    },
    sheet,
    locked,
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
