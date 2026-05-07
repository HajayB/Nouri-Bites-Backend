import mongoose, { Schema, Document } from "mongoose";

export interface MenuDocument extends Document {
  name: string;
  price: number;
  description: string;
  category: string;
  isAvailable: boolean;
  coverImageUrl?: string;
}

const menuSchema = new Schema<MenuDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    price: {
      type: Number,
      required: true,
    },
    description: {
      type: String,
    },
    category: {
      type: String,
      required: true,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    coverImageUrl: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

export const Menu = mongoose.model<MenuDocument>("Menu", menuSchema);
