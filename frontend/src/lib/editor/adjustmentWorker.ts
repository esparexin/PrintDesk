import type { BackgroundReplacementSpec, ImageAdjustments } from '@printdesk/contracts';
import {
  applyBackgroundMatteToRgba,
  applyPixelAdjustmentsToRgba,
  type SegmentationConfidenceMask,
} from '@printdesk/editor-core';

export type AdjustmentRequest =
  | {
      kind?: 'adjust';
      buffer: ArrayBuffer;
      width: number;
      height: number;
      adj: ImageAdjustments;
    }
  | {
      kind: 'matte';
      buffer: ArrayBuffer;
      width: number;
      height: number;
      mask: SegmentationConfidenceMask;
      spec: BackgroundReplacementSpec;
    };

self.addEventListener('message', ({ data }: MessageEvent<AdjustmentRequest>) => {
  const source = new Uint8ClampedArray(data.buffer);
  if (data.kind === 'matte') {
    const out = applyBackgroundMatteToRgba(source, data.width, data.height, data.mask, data.spec);
    self.postMessage(out.buffer, { transfer: [out.buffer] });
    return;
  }
  const output = new Uint8ClampedArray(source.length);
  applyPixelAdjustmentsToRgba(source, output, data.width, data.height, data.adj);
  self.postMessage(output.buffer, { transfer: [output.buffer] });
});
