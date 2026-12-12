import type { LayoutPlacement, LayoutPrintStatus, SheetCanvasSpec } from '@printdesk/contracts';

export interface SavedLayoutRecord {
  id: string;
  shopId: string;
  orderId: string;
  name: string;
  printStatus: LayoutPrintStatus;
  canvas: SheetCanvasSpec;
  items: LayoutPlacement[];
  createdByUserId: string;
  updatedByUserId: string;
  lastPrintedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateSavedLayoutRecordInput {
  shopId: string;
  orderId: string;
  name: string;
  canvas: SheetCanvasSpec;
  items: LayoutPlacement[];
  actorUserId: string;
}

export interface UpdateSavedLayoutRecordInput {
  name?: string | undefined;
  canvas: SheetCanvasSpec;
  items: LayoutPlacement[];
  actorUserId: string;
}

export interface SavedLayoutRepository {
  listByOrderScoped(shopId: string, orderId: string): Promise<SavedLayoutRecord[]>;
  countByOrderScoped(shopId: string, orderId: string): Promise<number>;
  findByIdScoped(
    shopId: string,
    orderId: string,
    layoutId: string,
  ): Promise<SavedLayoutRecord | null>;
  create(input: CreateSavedLayoutRecordInput): Promise<SavedLayoutRecord>;
  updateScoped(
    shopId: string,
    orderId: string,
    layoutId: string,
    input: UpdateSavedLayoutRecordInput,
  ): Promise<SavedLayoutRecord | null>;
  updatePrintStatusScoped(
    shopId: string,
    orderId: string,
    layoutId: string,
    printStatus: LayoutPrintStatus,
    actorUserId: string,
    now: Date,
  ): Promise<SavedLayoutRecord | null>;
  deleteScoped(shopId: string, orderId: string, layoutId: string): Promise<boolean>;
  deleteByOrderScoped(shopId: string, orderId: string): Promise<number>;
}
