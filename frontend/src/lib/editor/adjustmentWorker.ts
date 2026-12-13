import type { ImageAdjustments } from '@printdesk/contracts';
import { applyPixelAdjustmentsToRgba } from '@printdesk/editor-core';

export interface AdjustmentRequest {
  buffer: ArrayBuffer;
  width: number;
  height: number;
  adj: ImageAdjustments;
}

self.addEventListener('message', ({ data }: MessageEvent<AdjustmentRequest>) => {
  const source = new Uint8ClampedArray(data.buffer);
  const output = new Uint8ClampedArray(source.length);
  applyPixelAdjustmentsToRgba(source, output, data.width, data.height, data.adj);
  self.postMessage(output.buffer, { transfer: [output.buffer] });
});
