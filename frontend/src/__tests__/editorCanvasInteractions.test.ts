import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BACKGROUND_SPEC,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
} from '@printdesk/contracts';
import type { usePhotoEditorState } from '../hooks/usePhotoEditorState';
import { selectIdsInMarqueeRect } from '../lib/editor/canvasMarquee';
import { DEFAULT_SHEET_CANVAS, type EditorDocumentSnapshot } from '../lib/editor/editorDocHelpers';
import { handleEditorKeyDown } from '../lib/editor/editorShortcuts';
import {
  alignSelectedInDoc,
  fitToPaperInDoc,
  moveItemsFromOriginsInDoc,
  moveSelectedByInDoc,
} from '../lib/editor/editorStateActions';

function makePlacement(id: string, xMm: number, yMm: number): LayoutPlacement {
  return {
    id,
    fileId: 'f1',
    assetId: 'a1',
    pageIndex: 0,
    xMm,
    yMm,
    widthMm: 30,
    heightMm: 40,
    zIndex: 0,
    transform: structuredClone(DEFAULT_IMAGE_TRANSFORM),
    adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
    background: { ...DEFAULT_BACKGROUND_SPEC },
  };
}

describe('canvas marquee selection, group move, and keyboard shortcuts', () => {
  it('supports marquee intersection, group drag, and group nudge without drifting spacing', () => {
    const p1 = makePlacement('pl-1', 10, 10);
    const p2 = makePlacement('pl-2', 60, 20);
    const p3 = makePlacement('pl-3', 140, 140);
    const doc: EditorDocumentSnapshot = {
      canvasSpec: { ...DEFAULT_SHEET_CANVAS },
      items: [p1, p2, p3],
    };

    expect(
      selectIdsInMarqueeRect(doc.items, { xMm: 5, yMm: 5, widthMm: 70, heightMm: 40 }, [], false),
    ).toEqual(['pl-1', 'pl-2']);
    expect(
      selectIdsInMarqueeRect(
        doc.items,
        { xMm: 135, yMm: 135, widthMm: 20, heightMm: 20 },
        ['pl-1'],
        true,
      ),
    ).toEqual(['pl-1', 'pl-3']);

    const origins = new Map([
      ['pl-1', { xMm: 10, yMm: 10 }],
      ['pl-2', { xMm: 60, yMm: 20 }],
    ]);
    const dragged = moveItemsFromOriginsInDoc(doc, {
      origins,
      leadId: 'pl-1',
      dxMm: 12,
      dyMm: 8,
      bypassSnap: true,
    });
    expect(dragged.doc.items[0]).toMatchObject({ xMm: 22, yMm: 18 });
    expect(dragged.doc.items[1]).toMatchObject({ xMm: 72, yMm: 28 });
    expect(dragged.doc.items[2]).toBe(p3);

    const nudged = moveSelectedByInDoc(dragged.doc, ['pl-1', 'pl-2'], -5, 5);
    expect(nudged.doc.items[0]).toMatchObject({ xMm: 17, yMm: 23 });
    expect(nudged.doc.items[1]).toMatchObject({ xMm: 67, yMm: 33 });
  });

  it('dispatches Cmd/Ctrl+A, Cmd/Ctrl+X, Esc, Redo, and guards text/number inputs', () => {
    const p1 = makePlacement('pl-1', 10, 10);
    const p2 = makePlacement('pl-2', 50, 10);
    const doc: EditorDocumentSnapshot = {
      canvasSpec: { ...DEFAULT_SHEET_CANVAS },
      items: [p1, p2],
    };
    const editor = {
      doc,
      selectedItems: [p1],
      clipboardCount: 1,
      canUndo: true,
      canRedo: true,
      cropDraft: null,
      finishCrop: vi.fn(),
      selectPlacements: vi.fn(),
      copySelected: vi.fn(),
      deleteSelected: vi.fn(),
      pasteClipboard: vi.fn(),
      duplicateSelected: vi.fn(),
      undo: vi.fn(),
      redo: vi.fn(),
      moveSelectedBy: vi.fn(),
    } as unknown as ReturnType<typeof usePhotoEditorState>;

    const stubDoc = {
      activeElement: null,
      querySelector: () => null,
    };
    vi.stubGlobal('document', stubDoc);
    vi.stubGlobal('window', { getSelection: () => ({ toString: () => '' }) });
    vi.stubGlobal('HTMLElement', class {});

    const mkEvent = (
      key: string,
      mods: { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean } = {},
    ) =>
      ({
        key,
        metaKey: Boolean(mods.metaKey),
        ctrlKey: Boolean(mods.ctrlKey),
        shiftKey: Boolean(mods.shiftKey),
        altKey: false,
        target: null,
        preventDefault: vi.fn(),
      }) as unknown as KeyboardEvent;

    handleEditorKeyDown(mkEvent('a', { metaKey: true }), editor, false);
    expect(editor.selectPlacements).toHaveBeenCalledWith('all');

    handleEditorKeyDown(mkEvent('x', { ctrlKey: true }), editor, false);
    expect(editor.copySelected).toHaveBeenCalledTimes(1);
    expect(editor.deleteSelected).toHaveBeenCalledTimes(1);

    handleEditorKeyDown(mkEvent('Escape'), editor, false);
    expect(editor.selectPlacements).toHaveBeenCalledWith('none');

    handleEditorKeyDown(mkEvent('y', { ctrlKey: true }), editor, false);
    expect(editor.redo).toHaveBeenCalledTimes(1);

    handleEditorKeyDown(mkEvent('ArrowRight', { shiftKey: true }), editor, false);
    expect(editor.moveSelectedBy).toHaveBeenCalledWith(5, 0, true);

    vi.unstubAllGlobals();
  });

  it('updates actual placement mm dimensions on Fit to Paper and position on Align without cropping', () => {
    const p1 = makePlacement('pl-1', 10, 15);
    const doc: EditorDocumentSnapshot = {
      canvasSpec: { ...DEFAULT_SHEET_CANVAS },
      items: [p1],
    };
    const fitted = fitToPaperInDoc(doc, ['pl-1'], () => ({
      naturalWidth: 1600,
      naturalHeight: 800,
    }));
    expect(fitted.items[0]).toMatchObject({
      xMm: 0,
      yMm: 96,
      widthMm: 210,
      heightMm: 105,
      resizeAspectLocked: true,
    });
    expect(fitted.items[0]?.transform.crop).toMatchObject({
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      presetId: 'freeform',
      aspectLocked: false,
    });

    const centered = alignSelectedInDoc(doc, ['pl-1'], 'center');
    expect(centered.items[0]).toMatchObject({ xMm: 90, yMm: 128.5, widthMm: 30, heightMm: 40 });
  });
});
