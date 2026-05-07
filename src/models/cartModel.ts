import mongoose, { Schema, Document, Types } from "mongoose";

export interface CartDocument extends Document {
  userId?: Types.ObjectId;
  guestId?: string;
  menuId: Types.ObjectId;
  quantity: number;
  isGuest: boolean;
  // Snapshot of the menu price at the moment the item was added.
  // Used at checkout so users are charged what they saw, not the
  // current menu price which may have changed mid-shopping.
  priceAtAdd: number;
}

const cartSchema = new Schema<CartDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    guestId: {
      type: String,
      default: null,
      index: true,
    },
    menuId: {
      type: Schema.Types.ObjectId,
      ref: "Menu",
      required: true,
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    priceAtAdd: {
      type: Number,
      required: true,
      min: 0,
    },
    isGuest: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Exactly one of userId / guestId must be present
cartSchema.pre("validate", function (this: CartDocument) {
  if (!this.userId && !this.guestId) {
    throw new Error("Cart item must belong to a user or a guest");
  }
  if (this.userId && this.guestId) {
    throw new Error("Cart item cannot belong to both a user and a guest");
  }
});

// Prevent duplicate cart rows per (owner, menuItem)
cartSchema.index(
  { userId: 1, menuId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: "objectId" } } }
);
cartSchema.index(
  { guestId: 1, menuId: 1 },
  { unique: true, partialFilterExpression: { guestId: { $type: "string" } } }
);

// Auto-expire guest carts after 24h (matches guest record TTL)
cartSchema.index(
  { updatedAt: 1 },
  { expireAfterSeconds: 86400, partialFilterExpression: { isGuest: true } }
);

export const Cart = mongoose.model<CartDocument>("Cart", cartSchema);
