import {
  ORDER_EVENT_ACTORS,
  ORDER_STATUSES,
  type OrderEventActor,
  type OrderStatus,
} from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { registerSharedModel } from './sharedModel.js';

export interface OrderEventDocument {
  _id: Types.ObjectId;
  shopId: Types.ObjectId;
  orderId: Types.ObjectId;
  actorType: OrderEventActor;
  actorUserId: Types.ObjectId | null;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  createdAt: Date;
}

const orderEventSchema = new Schema<OrderEventDocument>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    actorType: { type: String, enum: ORDER_EVENT_ACTORS, required: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    fromStatus: { type: String, enum: [...ORDER_STATUSES, null], default: null },
    toStatus: { type: String, enum: ORDER_STATUSES, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

orderEventSchema.index({ orderId: 1, createdAt: 1 });
orderEventSchema.index({ shopId: 1, createdAt: -1 });

export const OrderEventModel = registerSharedModel<OrderEventDocument>(
  'OrderEvent',
  orderEventSchema,
);
