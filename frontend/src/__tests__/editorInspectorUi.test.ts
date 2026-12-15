import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { PhotoEditorAdjustPanel } from '../components/editor/PhotoEditorAdjustPanel';
import { PhotoEditorInspector } from '../components/editor/PhotoEditorInspector';
import { PhotoEditorSheetPanel } from '../components/editor/PhotoEditorSheetPanel';
import { PhotoRotationControl } from '../components/editor/PhotoRotationControl';
import type { useEditorAiTools } from '../hooks/useEditorAiTools';
import type { usePhotoEditorState } from '../hooks/usePhotoEditorState';
import {
  DEFAULT_INSPECTOR_SECTIONS,
  formatPaperSummary,
  loadInspectorSections,
  saveInspectorSections,
} from '../lib/editor/inspectorSections';
import {
  buildSelectedPhotoMenuItems,
  canDeleteSelectedPlacements,
} from '../lib/editor/selectedPhotoMenu';

const noop = () => undefined;

const CANVAS_SPEC: SheetCanvasSpec = {
  presetId: 'sheet_a4',
  widthMm: 210,
  heightMm: 297,
  unit: 'mm',
  pageCount: 2,
  spacingMm: 3,
  marginMm: 5,
  snapEnabled: true,
  showCuttingGuides: true,
};

const PLACEMENT: LayoutPlacement = {
  id: 'pl_1',
  fileId: 'f_1',
  assetId: 'as_1',
  pageIndex: 0,
  xMm: 10,
  yMm: 10,
  widthMm: 35,
  heightMm: 45,
  zIndex: 0,
  transform: DEFAULT_IMAGE_TRANSFORM,
  adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
};

const MENU_EDITOR = {
  doc: { canvasSpec: CANVAS_SPEC, items: [PLACEMENT] },
  activeItem: PLACEMENT,
  selectedItems: [PLACEMENT],
  clipboardCount: 1,
  canUndo: true,
  canRedo: false,
  cropDraft: null,
  startCrop: noop,
  finishCrop: noop,
  resetCropDraft: noop,
  rotateSelected90: noop,
  duplicateSelected: noop,
  copySelected: noop,
  pasteClipboard: noop,
  reorderActive: noop,
  undo: noop,
  redo: noop,
  deleteSelected: noop,
} as unknown as ReturnType<typeof usePhotoEditorState>;

describe('PR 3 inspector adjust focus warning, disclosure state, and selection menu', () => {
  it('shows Soft focus only when blurry without a persistent Clear focus badge', () => {
    const clearHtml = renderToStaticMarkup(
      createElement(PhotoEditorAdjustPanel, {
        adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
        selectedCount: 1,
        blurScore: 120,
        suggestedAutoEnhance: DEFAULT_IMAGE_ADJUSTMENTS,
        disabled: false,
        onChange: noop,
      }),
    );
    expect(clearHtml).not.toContain('Clear focus');
    expect(clearHtml).not.toContain('Soft focus');

    const blurryHtml = renderToStaticMarkup(
      createElement(PhotoEditorAdjustPanel, {
        adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
        selectedCount: 1,
        blurScore: 40,
        suggestedAutoEnhance: DEFAULT_IMAGE_ADJUSTMENTS,
        disabled: false,
        onChange: noop,
      }),
    );
    expect(blurryHtml).toContain('Soft focus');
  });

  it('shows stacking menu items only for multi-photo pages and guards last-photo deletion', () => {
    expect(canDeleteSelectedPlacements(1, 1)).toBe(false);
    expect(canDeleteSelectedPlacements(2, 2)).toBe(false);
    expect(canDeleteSelectedPlacements(2, 1)).toBe(true);

    const single = buildSelectedPhotoMenuItems({
      editor: MENU_EDITOR,
      locked: false,
      pageItemCount: 1,
    });
    expect(single.some((i) => i.id === 'front' || i.id === 'back')).toBe(false);
    expect(single.some((i) => i.id === 'rotate-cw' && i.label === 'Rotate 90° clockwise')).toBe(
      true,
    );
    expect(
      single.some((i) => i.id === 'rotate-ccw' && i.label === 'Rotate 90° anticlockwise'),
    ).toBe(true);
    expect(single.find((i) => i.id === 'remove')?.disabled).toBe(true);
    expect(single.find((i) => i.id === 'undo')?.disabled).toBe(false);
    expect(single.find((i) => i.id === 'redo')?.disabled).toBe(true);

    const multi = buildSelectedPhotoMenuItems({
      editor: MENU_EDITOR,
      locked: false,
      pageItemCount: 2,
    });
    expect(multi.some((i) => i.id === 'front')).toBe(true);
    expect(multi.some((i) => i.id === 'back')).toBe(true);
    expect(multi.some((i) => i.id === 'cut')).toBe(true);
    expect(multi.some((i) => i.id === 'select-all')).toBe(true);

    const emptyCanvasMenu = buildSelectedPhotoMenuItems({
      editor: { ...MENU_EDITOR, activeItem: null, selectedItems: [] },
      locked: false,
      pageItemCount: 2,
    });
    expect(emptyCanvasMenu.map((i) => i.id)).toEqual(['paste', 'select-all', 'undo', 'redo']);
  });

  it('formats paper summary and safely loads/saves disclosure defaults', () => {
    expect(formatPaperSummary(CANVAS_SPEC)).toBe('A4 · 210×297 mm · 2 pg');
    expect(loadInspectorSections()).toEqual(DEFAULT_INSPECTOR_SECTIONS);
    saveInspectorSections({ ...DEFAULT_INSPECTOR_SECTIONS, paper: true });
  });

  it('orders the 4 inspector sections with visible paper summary and without removed clutter', () => {
    const renderInspector = (overrides: Record<string, unknown> = {}) =>
      renderToStaticMarkup(
        createElement(PhotoEditorInspector, {
          editor: {
            ...MENU_EDITOR,
            selectedIds: [PLACEMENT.id],
            activePageIndex: 0,
            ...overrides,
          } as never,
          ai: {
            aiBusy: false,
            brushMode: 'off',
            brushRadiusNorm: 0.04,
            setBrushMode: noop,
          } as unknown as ReturnType<typeof useEditorAiTools>,
          activeAsset: undefined,
          locked: false,
        }),
      );

    const html = renderInspector();
    const paper = html.indexOf('Paper Size');
    const crop = html.indexOf('Crop &amp; Resize Photo');
    const adjust = html.indexOf('Photo Enhancement');
    const backdrop = html.indexOf('Background Removal &amp; Color');
    expect(paper).toBeGreaterThan(-1);
    expect(paper).toBeLessThan(crop);
    expect(crop).toBeLessThan(adjust);
    expect(adjust).toBeLessThan(backdrop);
    expect(html).toContain('A4 · 210×297 mm · 2 pg');
    expect(html).not.toContain('Paper &amp; Print Layout');
    expect(html).not.toContain('Photo actions');
    expect(html).not.toContain('Keep at least one photo on the sheet.');
    expect(html).not.toContain('Units');
    expect(html).not.toContain('>Snap<');
    expect(html).not.toContain('Lock resize aspect ratio');
    expect(html).not.toContain('Image fit');
    expect(html).not.toContain('Image zoom');
    expect(html).not.toContain('Passport Face Align');
    expect(html).toContain('Photo Preset Sizes');

    const sheetHtml = renderToStaticMarkup(
      createElement(PhotoEditorSheetPanel, {
        canvasSpec: CANVAS_SPEC,
        disabled: false,
        onUpdateCanvas: noop,
      }),
    );
    expect(sheetHtml).toContain('Paper Sizes');
    expect(sheetHtml).toContain('Paper orientation');
    expect(sheetHtml).toContain('portrait');
    expect(sheetHtml).toContain('landscape');
    expect(sheetHtml).toContain('Cutting guides');
    expect(sheetHtml).not.toContain('Units');
    expect(sheetHtml).not.toContain('Snap');
    expect(formatPaperSummary({ ...CANVAS_SPEC, widthMm: 297, heightMm: 210 })).toBe(
      'A4 · 297×210 mm · 2 pg',
    );

    const passportPlacement: LayoutPlacement = {
      ...PLACEMENT,
      transform: {
        ...DEFAULT_IMAGE_TRANSFORM,
        crop: { ...DEFAULT_IMAGE_TRANSFORM.crop, presetId: 'passport_35x45' },
      },
    };
    const passportHtml = renderInspector({
      doc: { canvasSpec: CANVAS_SPEC, items: [passportPlacement] },
      activeItem: passportPlacement,
      selectedIds: [passportPlacement.id],
      selectedItems: [passportPlacement],
    });
    expect(passportHtml).toContain('Passport Face Align');
    expect(passportHtml).not.toContain('Keep full photo');
    expect(passportHtml).not.toContain('Crop to 35×45');

    const croppingHtml = renderInspector({
      cropDraft: {
        itemId: PLACEMENT.id,
        crop: DEFAULT_IMAGE_TRANSFORM.crop,
        history: { past: [], present: DEFAULT_IMAGE_TRANSFORM.crop, future: [], maxDepth: 25 },
      },
    });
    expect(croppingHtml).toContain('Lock crop aspect ratio');
    expect(croppingHtml).toContain('Reset crop');
    expect(croppingHtml).toContain('Click empty canvas or press Enter to apply');
    expect(croppingHtml).not.toContain('Apply crop');
    expect(croppingHtml).not.toContain('Cancel crop');
    expect(croppingHtml).not.toContain('Crop source');

    const rotHtml = renderToStaticMarkup(
      createElement(PhotoRotationControl, { value: -22.5, disabled: false, onChange: noop }),
    );
    expect(rotHtml).toContain('aria-label="Rotate angle (degrees)"');
    expect(rotHtml).toContain('value="-22.5"');
    expect(rotHtml).toContain('type="range"');
  });
});
