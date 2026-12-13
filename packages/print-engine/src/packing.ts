import {
  EDITOR_RESOURCE_LIMITS,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';

export type SheetArrangeMode = { kind: 'count'; copiesPerTemplate: number } | { kind: 'fill_page' };
type PaperPoint = Pick<LayoutPlacement, 'xMm' | 'yMm'>;

// Round up so saving a fractional obstacle edge preserves the requested gap.
const roundUp = (mm: number) => Math.ceil(mm * 100 - 1e-8) / 100;

function findSpace(
  photo: LayoutPlacement,
  obstacles: readonly LayoutPlacement[],
  { widthMm, heightMm, marginMm, spacingMm }: SheetCanvasSpec,
): PaperPoint | null {
  const maxX = widthMm - marginMm - photo.widthMm;
  const maxY = heightMm - marginMm - photo.heightMm;
  if (maxX < marginMm || maxY < marginMm) return null;
  const candidates = new Set([marginMm]);
  for (const item of obstacles) {
    const bottom = roundUp(item.yMm + item.heightMm + spacingMm);
    if (bottom >= marginMm && bottom <= maxY) candidates.add(bottom);
  }
  const byLeft = [...obstacles].sort((a, b) => a.xMm - b.xMm);
  for (const yMm of [...candidates].sort((a, b) => a - b)) {
    let xMm = marginMm;
    for (const item of byLeft) {
      if (
        yMm >= item.yMm + item.heightMm + spacingMm - 1e-8 ||
        yMm + photo.heightMm + spacingMm <= item.yMm + 1e-8
      )
        continue;
      if (xMm + photo.widthMm + spacingMm <= item.xMm + 1e-8) break;
      xMm = Math.max(xMm, roundUp(item.xMm + item.widthMm + spacingMm));
    }
    if (xMm <= maxX + 1e-8) return { xMm, yMm };
  }
  return null;
}

export function autoArrangeItemsOnSheet(
  items: readonly LayoutPlacement[],
  canvas: SheetCanvasSpec,
  mode: SheetArrangeMode,
  idGenerator: () => string,
  pageIndex = 0,
  selectedIds: readonly string[] = [],
): { items: LayoutPlacement[]; pageCount: number; limited: boolean } {
  const pages = Array.from({ length: canvas.pageCount }, (_, index) =>
    items.filter((item) => item.pageIndex === index),
  );
  const page = pages[pageIndex]!;
  const templates = page.filter((item) => !selectedIds.length || selectedIds.includes(item.id));
  let total = items.length;
  let limited = false;

  // Move only originals on the active page. Each original reserves its old slot until it moves.
  for (const photo of templates) {
    const position = findSpace(
      photo,
      page.filter((item) => item.id !== photo.id),
      canvas,
    );
    if (position) page[page.indexOf(photo)] = { ...photo, ...position };
  }

  function addCopy(photo: LayoutPlacement, targetIndex: number, target: LayoutPlacement[]) {
    if (total >= EDITOR_RESOURCE_LIMITS.maxItemsPerLayout) return false;
    const position = findSpace(photo, target, canvas);
    if (!position) return false;
    const zIndex = target.reduce((top, item) => Math.max(top, item.zIndex), 0);
    target.push({ ...photo, ...position, id: idGenerator(), pageIndex: targetIndex, zIndex });
    total++;
    return true;
  }

  if (mode.kind === 'fill_page') {
    while (total < EDITOR_RESOURCE_LIMITS.maxItemsPerLayout) {
      const start = total;
      for (const photo of templates) addCopy(photo, pageIndex, page);
      if (start === total) break;
    }
    limited = total >= EDITOR_RESOURCE_LIMITS.maxItemsPerLayout;
  } else {
    const overflowStart = pages.length;
    for (let count = 1; count < mode.copiesPerTemplate; count++) {
      for (const photo of templates) {
        if (addCopy(photo, pageIndex, page)) continue;
        if (
          pages
            .slice(overflowStart)
            .some((target, offset) => addCopy(photo, overflowStart + offset, target))
        )
          continue;
        const nextPage: LayoutPlacement[] = [];
        if (
          pages.length < EDITOR_RESOURCE_LIMITS.maxPagesPerLayout &&
          addCopy(photo, pages.length, nextPage)
        ) {
          pages.push(nextPage);
        } else {
          limited = true;
        }
      }
    }
  }
  return { items: pages.flat(), pageCount: pages.length, limited };
}
