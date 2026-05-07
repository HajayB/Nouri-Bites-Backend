import mongoose, { Schema, Document } from "mongoose";

export interface DeliveryAddress {
  label: string;
  street: string;
  city: string;
  state: string;
  zipCode: string;
}

export interface UserDocument extends Document {
  name: string;
  email: string;
  password?: string;
  googleId?: string;
  profileImage?: string;
  phoneNumber?: string;
  deliveryAddresses: DeliveryAddress[];
  defaultAddressIndex: number;
  createdAt: Date;
  isVerified?: boolean;
  passwordChangedAt?: Date;
}

const deliveryAddressSchema = new Schema<DeliveryAddress>(
  {
    label: { type: String, trim: true, default: "Home" },
    street: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    zipCode: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const userSchema = new Schema<UserDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      index: true,
      trim: true,
    },

    googleId: {
      type: String,
    },

    profileImage: {
      type: String,
    },

    password: {
      type: String,
      required: function (this: UserDocument) {
        return !this.googleId;
      },
    },

    phoneNumber: {
      type: String,
      trim: true,
    },

    deliveryAddresses: {
      type: [deliveryAddressSchema],
      default: [],
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    defaultAddressIndex: {
      type: Number,
      default: 0,
    },

    passwordChangedAt: Date,
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const User = mongoose.model<UserDocument>("User", userSchema);