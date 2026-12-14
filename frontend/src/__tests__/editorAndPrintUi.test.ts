import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
  type OperatorOrderDetailDto,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { PhotoEditorCanvasStage } from '../components/editor/PhotoEditorCanvasStage';
import { PhotoEditorHeader } from '../components/editor/PhotoEditorHeader';
import { PhotoEditorInspector } from '../components/editor/PhotoEditorInspector';
import { PhotoEditorSourceRail } from '../components/editor/PhotoEditorSourceRail';
import { PhotoEditorWorkspace } from '../components/editor/PhotoEditorWorkspace';
import { PrintPreviewStage } from '../components/shop/PrintPreviewStage';
import { PrintWorkspacePanel } from '../components/shop/PrintWorkspacePanel';
import { RangeField } from '../components/ui/RangeField';
import type { useEditorAiTools } from '../hooks/useEditorAiTools';
import type { usePhotoEditorState } from '../hooks/usePhotoEditorState';
import { AdjustmentWorkerPool } from '../lib/editor/adjustmentWorkerClient';
import { getSheetSurfaceStyle } from '../lib/editor/editorStateActions';
import { EditorImageResourcePool } from '../lib/editor/imageResourcePool';
import type { LoadedPrintFileEntry } from '../lib/print/printWorkspaceState';

const noop = () => undefined;
const r = <P extends object>(c: ComponentType<P>, props: P) =>
  renderToStaticMarkup(createElement(c, props));

const makeOrderFile = (
  id: string,
  name: string,
  ext: 'jpg' | 'pdf',
  mime: 'image/jpeg' | 'application/pdf',
): OperatorOrderDetailDto['files'][number] => ({
  id,
  assetId: `as_${id}`,
  originalFilename: name,
  extension: ext,
  mimeType: mime,
  sizeBytes: 185_000,
  stage: 'originals',
  scanStatus: 'CLEAN',
  failureReason: null,
});

const ORDER_FIXTURE: OperatorOrderDetailDto = {
  id: 'ord_pr4_1',
  shopId: 'shop_pr4',
  orderNumber: 'PD-2099',
  customerName: 'Meera Nair',
  status: 'RECEIVED',
  downloadAuthorized: true,
  downloadConsentUpdatedAt: '2026-12-13T09:00:00.000Z',
  filesCount: 2,
  storageCleanupStatus: 'NONE',
  uploadCompletedAt: '2026-12-13T09:00:00.000Z',
  expiresAt: '2026-12-13T10:30:00.000Z',
  createdAt: '2026-12-13T09:00:00.000Z',
  printInstructions: 'Passport 8 copies glossy paper, no border clipping',
  files: [
    makeOrderFile('f_p1', 'studio-portrait.jpg', 'jpg', 'image/jpeg'),
    makeOrderFile('f_p2', 'application-form.pdf', 'pdf', 'application/pdf'),
  ],
};

const CANVAS_SPEC: SheetCanvasSpec = {
  presetId: 'a4',
  widthMm: 210,
  heightMm: 297,
  unit: 'mm',
  pageCount: 2,
  spacingMm: 4,
  marginMm: 5,
  snapEnabled: true,
  showCuttingGuides: true,
};
const PLACEMENT_1: LayoutPlacement = {
  id: 'pl_pr4_1',
  fileId: 'f_p1',
  assetId: 'as_p1',
  pageIndex: 0,
  xMm: 12,
  yMm: 14,
  widthMm: 35,
  heightMm: 45,
  zIndex: 0,
  transform: DEFAULT_IMAGE_TRANSFORM,
  adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
};

const makeMockEditor = (activeItem: LayoutPlacement | null) =>
  ({
    doc: { canvasSpec: CANVAS_SPEC, items: activeItem ? [activeItem] : [] },
    activeItem,
    selectedIds: activeItem ? [activeItem.id] : [],
    selectedItems: activeItem ? [activeItem] : [],
    clipboardCount: 0,
    activePageIndex: 0,
    beforeMode: false,
    snapGuides: [],
    canUndo: Boolean(activeItem),
    canRedo: false,
    setActivePageIndex: noop,
    toggleBeforeMode: noop,
    clearGuides: noop,
    selectPlacement: noop,
    moveItem: noop,
    dragCropDraft: noop,
  }) as unknown as ReturnType<typeof usePhotoEditorState>;

const MOCK_AI = {
  aiBusy: false,
  feedback: null,
  brushMode: 'off',
  brushRadiusNorm: 0.04,
  setBrushMode: noop,
} as unknown as ReturnType<typeof useEditorAiTools>;

describe('PR 4 photo editor and print workspace UI/UX rendering', () => {
  it('renders compact header, unsaved state guard, source rail, responsive canvas, and sliders', () => {
    const nearExpiry = Date.parse('2026-12-13T10:00:00.000Z');
    const headerHtml = r(PhotoEditorHeader, {
      orderNumber: ORDER_FIXTURE.orderNumber,
      customerName: ORDER_FIXTURE.customerName,
      expiresAt: ORDER_FIXTURE.expiresAt,
      nowMs: nearExpiry,
      expired: false,
      layoutName: 'Visa Sheet A4',
      hasUnsavedChanges: true,
      locked: false,
      beforeMode: true,
      onNameChange: noop,
      onToggleBefore: noop,
      onClose: noop,
    });
    const has = (h: string, ...xs: string[]) => xs.forEach((x) => expect(h).toContain(x));
    has(headerHtml, 'Unsaved edits', 'Showing Original', 'Discard unsaved edits?', 'Back to order');
    expect(headerHtml).not.toContain('>Undo<');
    expect(headerHtml).not.toContain('>Redo<');

    const railHtml = r(PhotoEditorSourceRail, {
      files: [ORDER_FIXTURE.files[0]!],
      printInstructions: ORDER_FIXTURE.printInstructions,
      expired: false,
      onAddFile: noop,
    });
    has(railHtml, 'studio-portrait.jpg', 'Passport 8 copies glossy paper', '+ Add');

    const pool = new EditorImageResourcePool();
    const workers = new AdjustmentWorkerPool();
    const stageHtml = r(PhotoEditorCanvasStage, {
      editor: makeMockEditor(PLACEMENT_1),
      orderFiles: ORDER_FIXTURE.files,
      pool,
      workerPool: workers,
      assetVersion: 1,
      disabled: false,
    });
    has(
      stageHtml,
      'data-canvas-surface="true"',
      '210×297 mm sheet',
      'Zoom out canvas',
      '100%',
      'Zoom in canvas',
      'Resize handle nw',
      'Page 2',
    );
    expect(stageHtml).not.toContain('Selected 35×45 mm');
    expect(getSheetSurfaceStyle(CANVAS_SPEC, 1.5)).toMatchObject({ aspectRatio: '210 / 297' });
    expect(getSheetSurfaceStyle(CANVAS_SPEC, 1.5).width).toContain('* 1.5)');
    pool.disposeAll();
    workers.terminateAll();

    const emptyInspector = r(PhotoEditorInspector, {
      editor: makeMockEditor(null),
      ai: MOCK_AI,
      activeAsset: undefined,
      locked: false,
    });
    expect(emptyInspector).toContain('Select a photo on the sheet or add one from Order Images');

    const rangeHtml = r(RangeField, {
      label: 'Brightness',
      value: 25,
      displayValue: '+25',
      min: -100,
      max: 100,
      onChange: noop,
    });
    expect(rangeHtml).toContain('pd-range');
    expect(rangeHtml).toContain('--slider-progress:62.5%');
    expect(rangeHtml).toContain('aria-valuetext="+25"');

    const wsHtml = r(PhotoEditorWorkspace, {
      shopId: ORDER_FIXTURE.shopId,
      order: ORDER_FIXTURE,
      initialFiles: [ORDER_FIXTURE.files[0]!],
      initialLayout: null,
      nowMs: nearExpiry,
      onSaved: noop,
      onClose: noop,
    });
    expect(wsHtml).toContain('Save &amp; Print');
    expect(wsHtml).toContain('Save &amp; Close');
  });

  it('renders print workspace instructions, multi-file PDF tab action, and manual confirmation cleanly', () => {
    const entries: LoadedPrintFileEntry[] = [
      {
        file: ORDER_FIXTURE.files[1]!,
        status: 'ready',
        objectUrl: 'blob:pr4/doc-pdf',
        error: null,
      },
      {
        file: ORDER_FIXTURE.files[0]!,
        status: 'ready',
        objectUrl: 'blob:pr4/img-jpg',
        error: null,
      },
    ];
    const previewHtml = r(PrintPreviewStage, {
      entries,
      activeIndex: 0,
      activeEntry: entries[0]!,
      pdfIframeRef: { current: null },
      onSelectIndex: noop,
      onRetryLoad: noop,
      onDecodeFailed: noop,
    });
    expect(previewHtml).toContain('1. application-form.pdf');
    expect(previewHtml).toContain('File 1 of 2');
    expect(previewHtml).toContain('Open PDF in tab');

    const panelHtml = r(PrintWorkspacePanel, {
      shopId: ORDER_FIXTURE.shopId,
      order: ORDER_FIXTURE,
      selectedFileIds: ['f_p1', 'f_p2'],
      nowMs: Date.parse('2026-12-13T10:00:00.000Z'),
      mutatingStatus: false,
      onClose: noop,
      onStatusTransition: noop,
    });
    expect(panelHtml).toContain('Print Preview');
    expect(panelHtml).toContain('Passport 8 copies glossy paper');
    expect(panelHtml).toContain('Start Preparing');
  });
});
