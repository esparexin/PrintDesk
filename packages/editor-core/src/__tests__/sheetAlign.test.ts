import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
} from '@printdesk/contracts';
import { alignPlacementsToSheet, computeFitToPaperPlacementRect } from '../index.js';

const makePlacement = (
  id: string,
  xMm: number,
  yMm: number,
  widthMm = 40,
  heightMm = 20,
): LayoutPlacement => ({
  id,
  fileId: 'f1',
  assetId: 'a1',
  pageIndex: 0,
  xMm,
  yMm,
  widthMm,
  heightMm,
  zIndex: 0,
  transform: structuredClone(DEFAULT_IMAGE_TRANSFORM),
  adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
});

describe('sheetAlign Fit to Paper and sheet alignment', () => {
  const a4 = { widthMm: 210, heightMm: 297 };

  it('fits a landscape image onto A4 preserving aspect ratio without cropping or distortion', () => {
    const rect = computeFitToPaperPlacementRect({
      currentRect: { xMm: 5, yMm: 5, widthMm: 88, heightMm: 44 },
      naturalWidth: 1600,
      naturalHeight: 800,
      crop: DEFAULT_IMAGE_TRANSFORM.crop,
      rotationDeg: 0,
      canvasSpec: a4,
    });
    expect(rect).toEqual({ xMm: 0, yMm: 96, widthMm: 210, heightMm: 105 });
  });

  it('accounts for active crop and 90° rotation when fitting to paper', () => {
    const rect = computeFitToPaperPlacementRect({
      currentRect: { xMm: 10, yMm: 10, widthMm: 40, heightMm: 40 },
      naturalWidth: 1000,
      naturalHeight: 1000,
      crop: { ...DEFAULT_IMAGE_TRANSFORM.crop, width: 0.5, height: 1 },
      rotationDeg: 90,
      canvasSpec: a4,
    });
    expect(rect.widthMm / rect.heightMm).toBeCloseTo(0.5, 2);
    // At 90° rotation, heightMm maps along sheet width (210mm) and widthMm along sheet height (297mm)
    expect(rect.widthMm).toBeCloseTo(105, 1);
    expect(rect.heightMm).toBeCloseTo(210, 1);
    expect(rect.xMm + rect.widthMm / 2).toBeCloseTo(105, 1);
    expect(rect.yMm + rect.heightMm / 2).toBeCloseTo(148.5, 1);
  });

  it('aligns single, rotated, and multi-selected placements accurately on the sheet', () => {
    const p1 = makePlacement('p1', 10, 15, 40, 20);
    const centered = alignPlacementsToSheet([p1], ['p1'], a4, 'center');
    expect(centered[0]).toMatchObject({ xMm: 85, yMm: 138.5 });

    const p2 = makePlacement('p2', 60, 45, 30, 30);
    const groupRight = alignPlacementsToSheet([p1, p2], ['p1', 'p2'], a4, 'right');
    // Group maxX was 90 (60 + 30), shift dx = 210 - 90 = +120
    expect(groupRight[0]).toMatchObject({ xMm: 130, yMm: 15 });
    expect(groupRight[1]).toMatchObject({ xMm: 180, yMm: 45 });

    const rotated = {
      ...makePlacement('rot', 20, 20, 60, 20),
      transform: { ...DEFAULT_IMAGE_TRANSFORM, rotationDeg: 90 },
    };
    const topAligned = alignPlacementsToSheet([rotated], ['rot'], a4, 'top');
    // Rotated 90deg height is 60mm, centered at y+10 -> top edge at y-20 -> top=0 => y=20
    expect(topAligned[0]?.yMm).toBe(20);
  });
});
