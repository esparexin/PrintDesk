import {
  LAYOUT_PRINT_STATUSES,
  type LayoutPlacement,
  type LayoutPrintStatus,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { registerSharedModel } from './sharedModel.js';

export interface SavedLayoutDocument {
  _id: Types.ObjectId;
  shopId: Types.ObjectId;
  orderId: Types.ObjectId;
  name: string;
  printStatus: LayoutPrintStatus;
  canvas: SheetCanvasSpec;
  items: LayoutPlacement[];
  createdByUserId: Types.ObjectId;
  updatedByUserId: Types.ObjectId;
  lastPrintedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const savedLayoutSchema = new Schema<SavedLayoutDocument>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    name: { type: String, required: true, trim: true },
    printStatus: {
      type: String,
      enum: LAYOUT_PRINT_STATUSES,
      required: true,
      default: 'PENDING_PRINT',
    },
    canvas: { type: Schema.Types.Mixed, required: true },
    items: { type: Schema.Types.Mixed, required: true },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    lastPrintedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

savedLayoutSchema.index({ shopId: 1, orderId: 1, updatedAt: -1 });
savedLayoutSchema.index({ shopId: 1, orderId: 1, name: 1 }, { unique: true });

export const SavedLayoutModel = registerSharedModel<SavedLayoutDocument>(
  'SavedLayout',
  savedLayoutSchema,
);
