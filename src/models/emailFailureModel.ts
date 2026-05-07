import mongoose, { Schema, Document } from "mongoose";

/**
 * Captures every email send failure so we can audit and retry.
 *
 * Email is "fire-and-forget" today — services do `.catch(console.error)` and
 * move on. That's invisible in production: a Resend hiccup or DNS blip means
 * users silently miss confirmations and we'd never know. Logging failures to
 * a collection gives us a paper trail and a target for future retry.
 *
 * `resolvedAt` lets a future retry job mark items as recovered without
 * deleting the audit record.
 */
export interface EmailFailureDocument extends Document {
  to: string;
  subject: string;
  errorMessage: string;
  errorName?: string;
  attempts: number;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const emailFailureSchema = new Schema<EmailFailureDocument>(
  {
    to: { type: String, required: true, index: true },
    subject: { type: String, required: true },
    errorMessage: { type: String, required: true },
    errorName: { type: String },
    attempts: { type: Number, default: 1 },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

export const EmailFailure = mongoose.model<EmailFailureDocument>(
  "EmailFailure",
  emailFailureSchema
);
