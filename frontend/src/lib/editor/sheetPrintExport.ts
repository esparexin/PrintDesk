import type { LayoutPlacement, SheetCanvasSpec } from '@printdesk/contracts';
import { printImageBatchViaIframe, type PrintableImageSource } from '../print/nativePrintRunner';
import type { AdjustmentWorkerPool } from './adjustmentWorkerClient';
import { renderSheetPageCanvas } from './canvasRenderer';
import type { EditorImageResourcePool } from './imageResourcePool';

/** Renders watermark-free sheet pages at 300 DPI ceiling and invokes existing Phase 08 native printing. */
export async function printComposedSheetViaNativeDialog(input: {
  canvasSpec: SheetCanvasSpec;
  items: readonly LayoutPlacement[];
  pool: EditorImageResourcePool;
  workerPool: AdjustmentWorkerPool;
  signal?: AbortSignal | undefined;
}) {
  const sources: PrintableImageSource[] = [];
  const offscreen = document.createElement('canvas');
  const exportBitmaps = new Map<string, ImageBitmap>();
  const revokeAll = () => sources.forEach((s) => URL.revokeObjectURL(s.objectUrl));
  let launched = false;
  try {
    for (let pageIndex = 0; pageIndex < input.canvasSpec.pageCount; pageIndex += 1) {
      if (input.signal?.aborted) break;
      await renderSheetPageCanvas({
        targetCanvas: offscreen,
        pageIndex,
        canvasSpec: input.canvasSpec,
        items: input.items,
        pool: input.pool,
        workerPool: input.workerPool,
        dpi: 300,
        highResExport: true,
        exportBitmaps,
        signal: input.signal,
      });
      const blob = await new Promise<Blob | null>((res) => offscreen.toBlob(res, 'image/png'));
      if (blob) {
        sources.push({
          id: `sheet_page_${pageIndex + 1}`,
          originalFilename: `sheet-page-${pageIndex + 1}.png`,
          objectUrl: URL.createObjectURL(blob),
        });
      }
    }
    if (sources.length === 0) return 'unsupported';
    const outcome = await printImageBatchViaIframe(sources, input.canvasSpec);
    launched = outcome === 'invoked';
    if (launched && typeof window !== 'undefined') {
      window.addEventListener('afterprint', revokeAll, { once: true });
      globalThis.setTimeout(revokeAll, 60_000);
    }
    return outcome;
  } finally {
    if (!launched) revokeAll();
    exportBitmaps.forEach((bmp) => bmp.close());
    exportBitmaps.clear();
    offscreen.width = 0;
    offscreen.height = 0;
  }
}
