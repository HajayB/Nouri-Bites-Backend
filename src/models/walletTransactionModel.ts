import mongoose, { Schema, Document, Types } from "mongoose";

export type TransactionType = "CREDIT" | "DEBIT";
export type TransactionReason = "REFUND" | "TOP_UP" | "ORDER_PAYMENT";

export interface WalletTransactionDocument extends Document {
  walletId: Types.ObjectId;
  userId: Types.ObjectId;
  type: TransactionType;
  reason: TransactionReason;
  amount: number;
  description: string;
  // referenceId is a free-form external/internal reference (e.g. a Paystack
  // transaction id, an order id, etc.) used for idempotency. Stored as a
  // string so it can hold non-ObjectId values like Paystack's numeric ids.
  referenceId?: string;
  balanceBefore: number;
  balanceAfter: number;
  createdAt: Date;
}

const walletTransactionSchema = new Schema<WalletTransactionDocument>(
  {
    walletId: {
      type: Schema.Types.ObjectId,
      ref: "Wallet",
      required: true,
      index: true,
    },

    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    type: {
      type: String,
      enum: ["CREDIT", "DEBIT"],
      required: true,
    },

    reason: {
      type: String,
      enum: ["REFUND", "TOP_UP", "ORDER_PAYMENT"],
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    referenceId: {
      type: String,
      required: false,
      index: true,
      unique: true,
      sparse: true,
    },

    balanceBefore: {
      type: Number,
      required: true,
    },

    balanceAfter: {
      type: Number,
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const WalletTransaction = mongoose.model<WalletTransactionDocument>(
  "WalletTransaction",
  walletTransactionSchema
);
