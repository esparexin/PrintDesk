import type { ImageFitMode } from '@printdesk/contracts';

type Size = { width: number; height: number };

export function computeImageFitSize(
  source: Size,
  frame: Size,
  mode: ImageFitMode,
  rotationDeg = 0,
): Size {
  const angle = (rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  // Fill must cover the frame projected onto both image axes.
  const scale =
    mode === 'fill'
      ? Math.max(
          (frame.width * cos + frame.height * sin) / source.width,
          (frame.width * sin + frame.height * cos) / source.height,
        )
      : Math.min(
          frame.width / (source.width * cos + source.height * sin),
          frame.height / (source.width * sin + source.height * cos),
        );
  return { width: source.width * scale, height: source.height * scale };
}
