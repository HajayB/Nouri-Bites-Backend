import mongoose, { Schema, Document } from "mongoose";

export type OrderStatus = "PENDING" | "CONFIRMED" | "PREPARING" | "SHIPPED" | "DELIVERED" | "FAILED" | "CANCELLED";

export interface OrderItem {
  menuId: mongoose.Types.ObjectId;
  name: string;
  price: number;
  quantity: number;
}

export interface DeliveryAddress {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  phoneNumber: string;
}

export interface OrderDocument extends Document {
  userId?: mongoose.Types.ObjectId;
  guestId?: string;
  customerName: string;
  customerEmail: string;
  deliveryAddress: DeliveryAddress;
  items: OrderItem[];
  totalPrice: number;
  status: OrderStatus|string;
  isGuest: boolean;
  adminNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<OrderItem>(
  {
    menuId: {
      type: Schema.Types.ObjectId,
      ref: "Menu",
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false }
);

const deliveryAddressSchema = new Schema<DeliveryAddress>(
  {
    street: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    zipCode: { type: String, required: true, trim: true },
    phoneNumber: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const orderSchema = new Schema<OrderDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false,
      default: null,
      index: true,
    },
    guestId: {
      type: String,
      required: false,
      default: null,
      index: true,
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
    },
    customerEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    deliveryAddress: {
      type: deliveryAddressSchema,
      required: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: [(val: OrderItem[]) => val.length > 0, "Order must have at least one item"],
    },
    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ["PENDING", "CONFIRMED", "PREPARING", "SHIPPED", "DELIVERED", "FAILED", "CANCELLED"],
      default: "PENDING",
      index: true,
    },
    isGuest: {
      type: Boolean,
      default: false,
    },
    adminNote: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const Order = mongoose.model<OrderDocument>("Order", orderSchema);
