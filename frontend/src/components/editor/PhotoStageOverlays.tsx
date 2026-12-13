'use client';

import type { MaskBrushMode, MaskBrushStroke, OperatorOrderFileDto } from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { SheetSourcePreview } from '../../lib/editor/canvasRenderer';
import * as st from '../../lib/editor/editorStateActions';
import type { LoadedEditorSourceAsset } from '../../lib/editor/imageResourcePool';
import { PhotoFrameHandles } from './PhotoFrameHandles';
import { PhotoImageBounds } from './PhotoImageBounds';
import { PhotoPlacementTarget } from './PhotoPlacementTarget';
import { SourceBrushTarget } from './SourceBrushTarget';

/** Interactive sheet overlays: snap guides, placements, image bounds, crop/resize handles, and brush. */
export function PhotoStageOverlays({
  editor,
  orderFiles,
  surfaceRef,
  asset,
  imageAspect,
  sourcePreview,
  brushMode,
  brushRadiusNorm,
  disabled,
  onContextMenu,
  onCommitBrushStroke,
  onExitBrush,
}: {
  editor: ReturnType<typeof usePhotoEditorState>;
  orderFiles: readonly OperatorOrderFileDto[];
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  asset: LoadedEditorSourceAsset | undefined;
  imageAspect: number;
  sourcePreview: SheetSourcePreview | null;
  brushMode: 'off' | MaskBrushMode;
  brushRadiusNorm?: number | undefined;
  disabled: boolean;
  onContextMenu: (x: number, y: number) => void;
  onCommitBrushStroke?: ((itemId: string, stroke: MaskBrushStroke) => void) | undefined;
  onExitBrush?: (() => void) | undefined;
}) {
  const { canvasSpec, items } = editor.doc;
  const { activePageIndex, beforeMode, activeItem } = editor;
  const pageItems = items.filter((i) => i.pageIndex === activePageIndex);

  return (
    <>
      {editor.snapGuides.map((g, idx) => (
        <div
          key={idx}
          style={st.getSnapGuideStyle(g.axis, g.positionMm, canvasSpec)}
          className={`pointer-events-none absolute bg-[var(--color-accent)] ${g.axis === 'x' ? 'inset-y-0 w-px' : 'inset-x-0 h-px'}`}
        />
      ))}
      {!sourcePreview &&
        pageItems.map((item) => (
          <PhotoPlacementTarget
            key={item.id}
            item={item}
            name={orderFiles.find((f) => f.id === item.fileId)?.originalFilename ?? 'Photo'}
            editor={editor}
            surfaceRef={surfaceRef}
            disabled={disabled}
            onContextMenu={onContextMenu}
          />
        ))}
      {activeItem && asset && !sourcePreview && !beforeMode && !disabled && (
        <PhotoImageBounds
          item={activeItem}
          canvasSpec={canvasSpec}
          source={{ width: asset.naturalWidth, height: asset.naturalHeight }}
        />
      )}
      {activeItem && !beforeMode && !disabled && sourcePreview?.tool !== 'brush' && (
        <PhotoFrameHandles
          item={activeItem}
          surfaceRef={surfaceRef}
          cropSource={sourcePreview?.fullRect ?? null}
          imageAspect={imageAspect}
          disabled={disabled}
          editor={editor}
        />
      )}
      {activeItem && sourcePreview?.tool === 'brush' && brushMode !== 'off' && (
        <SourceBrushTarget
          rect={sourcePreview.fullRect}
          canvasSpec={canvasSpec}
          mode={brushMode}
          radius={brushRadiusNorm}
          onStroke={(stroke) => onCommitBrushStroke?.(activeItem.id, stroke)}
          onExitBrush={onExitBrush}
        />
      )}
    </>
  );
}
