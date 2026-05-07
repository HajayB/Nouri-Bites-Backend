import mongoose, { Schema, Document, Types } from "mongoose";

export type PaymentStatus = "PENDING" | "SUCCESS" | "FAILED" | "REFUNDED";

export interface PaymentDocument extends Document {
  userId?: Types.ObjectId;
  orderId: Types.ObjectId;

  amount: number;
  email: string;

  reference: string;
  status: PaymentStatus;
  isGuest: boolean;

  createdAt: Date;
}

const paymentSchema = new Schema<PaymentDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false,
      default: null,
      index: true,
    },

    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    reference: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    status: {
      type: String,
      enum: ["PENDING", "SUCCESS", "FAILED", "REFUNDED"],
      default: "PENDING",
    },

    isGuest: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const Payment = mongoose.model<PaymentDocument>(
  "Payment",
  paymentSchema
);
