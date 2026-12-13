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
  const bounds = computePlacementImageGeometry(
    source,
    frame,
    item.imageFit ?? 'fit',
    item.transform,
  );
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute overflow-hidden"
      style={getPlacementBoxStyle(item, canvasSpec)}
    >
      <div
        className="absolute border border-dashed border-white outline outline-[var(--color-text-secondary)]"
        style={{
          width: `${(bounds.width / frame.width) * 100}%`,
          height: `${(bounds.height / frame.height) * 100}%`,
          left: `${(bounds.centerX / frame.width) * 100}%`,
          top: `${(bounds.centerY / frame.height) * 100}%`,
          transform: `translate(-50%, -50%) rotate(${bounds.rotationDeg}deg)`,
        }}
      />
    </div>
  );
}
