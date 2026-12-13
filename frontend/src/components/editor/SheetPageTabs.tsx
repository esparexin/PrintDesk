'use client';

import { TabList } from '../ui/TabList';

export interface SheetPageTabsProps {
  pageCount: number;
  activePageIndex: number;
  onSelectPage: (pageIndex: number) => void;
}

/** Accessible tab strip switching between multi-page sheet composition canvases. */
export function SheetPageTabs({ pageCount, activePageIndex, onSelectPage }: SheetPageTabsProps) {
  if (pageCount <= 1) return null;
  const items = Array.from({ length: pageCount }, (_, idx) => ({
    value: String(idx),
    label: `Page ${idx + 1}`,
  }));

  return (
    <TabList
      label="Sheet pages"
      variant="subtle"
      size="sm"
      scrollable
      items={items}
      value={String(activePageIndex)}
      onChange={(val) => onSelectPage(Number(val))}
      className="max-w-full justify-center pb-0.5"
    />
  );
}
