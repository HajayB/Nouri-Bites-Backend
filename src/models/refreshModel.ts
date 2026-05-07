import mongoose, { Schema, Document, Types } from "mongoose";

interface RefreshTokenDocument extends Document {
  tokenHash: string;
  replacedByTokenHash?: string;
  userId: Types.ObjectId;
  expiresAt: Date;
  revokedAt?: Date;
  userAgent?: string;
  ipAddress?: string;

  isExpired: boolean;
  isActive: boolean;
}
const RefreshSchema = new Schema<RefreshTokenDocument>({
    tokenHash: {
        type: String,
        required: true,
        index:true,
    },
    replacedByTokenHash:{
        type: String,
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index:true,
    },
    expiresAt: {
        type: Date,
        required: true,
        index:true,
    },
    revokedAt: {
        type: Date,
    },
    userAgent: {
        type: String,
    },
    ipAddress: {
        type: String,
    },

}, { timestamps: true });

RefreshSchema.virtual("isExpired").get(function (this: RefreshTokenDocument) {
  return Date.now() >= this.expiresAt.getTime();
});

RefreshSchema.virtual("isActive").get(function (this: RefreshTokenDocument) {
  return !this.revokedAt && !this.isExpired;
});

RefreshSchema.index({ userId: 1, expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = mongoose.model<RefreshTokenDocument>(
  "RefreshToken",
  RefreshSchema
);