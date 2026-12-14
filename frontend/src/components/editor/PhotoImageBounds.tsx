import type { LayoutPlacement, SheetCanvasSpec } from '@printdesk/contracts';
import { computePlacementImageGeometry, isPerspectiveIdentity } from '@printdesk/editor-core';
import { getPlacementBoxStyle } from '../../lib/editor/editorStateActions';

export function PhotoImageBounds({
  item,
  canvasSpec,
  source,
}: {
  item: LayoutPlacement;
  canvasSpec: SheetCanvasSpec;
  source: { width: number; height: number };
}) {
  if (!isPerspectiveIdentity(item.transform.perspective)) return null;
  const frame = { width: item.widthMm, height: item.heightMm };
  const mode = item.imageFit ?? 'fit';
  const rotateFrame = mode === 'fit';
  const bounds = computePlacementImageGeometry(source, frame, mode, item.transform);
  if (
    Math.abs(bounds.width - frame.width) < 0.2 &&
    Math.abs(bounds.height - frame.height) < 0.2 &&
    Math.abs(bounds.centerX - frame.width / 2) < 0.2 &&
    Math.abs(bounds.centerY - frame.height / 2) < 0.2
  ) {
    return null;
  }
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute overflow-hidden"
      style={{
        ...getPlacementBoxStyle(item, canvasSpec),
        transform:
          rotateFrame && item.transform.rotationDeg
            ? `rotate(${item.transform.rotationDeg}deg)`
            : undefined,
      }}
    >
      <div
        className="absolute border border-dashed border-white outline outline-[var(--color-text-secondary)]"
        style={{
          width: `${(bounds.width / frame.width) * 100}%`,
          height: `${(bounds.height / frame.height) * 100}%`,
          left: `${(bounds.centerX / frame.width) * 100}%`,
          top: `${(bounds.centerY / frame.height) * 100}%`,
          transform: rotateFrame
            ? 'translate(-50%, -50%)'
            : `translate(-50%, -50%) rotate(${bounds.rotationDeg}deg)`,
        }}
      />
    </div>
  );
}
