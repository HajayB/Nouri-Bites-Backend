import mongoose from "mongoose";
import { Wallet } from "../models/walletModel";
import { WalletTransaction, type TransactionReason } from "../models/walletTransactionModel";
import { paystackConfig } from "../config/paystack";
import { env } from "../config/env";
import { User } from "../models/userModel";
import { sendWalletFundedEmail } from "./emailService";

export const getOrCreateWallet = async (userId: string) => {
  let wallet = await Wallet.findOne({ userId });

  if (!wallet) {
    wallet = await Wallet.create({ userId, balance: 0 });
  }

  return wallet;
};

export const getWalletBalance = async (userId: string) => {
  const wallet = await getOrCreateWallet(userId);
  return { balance: wallet.balance };
};

export const getWalletTransactions = async (userId: string, page = 1, limit = 10) => {
  const skip = (page - 1) * limit;

  const [transactions, total] = await Promise.all([
    WalletTransaction.find({ userId })
      .select("-__v")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    WalletTransaction.countDocuments({ userId }),
  ]);

  return {
    data: transactions,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const creditWallet = async (
  userId: string,
  amount: number,
  reason: TransactionReason,
  description: string,
  referenceId?: string
) => {
  const wallet = await getOrCreateWallet(userId);
  const balanceBefore = wallet.balance;

  const updatedWallet = await Wallet.findOneAndUpdate(
    { userId },
    { $inc: { balance: amount } },
    { returnDocument: "after" }
  );

  if (!updatedWallet) {
    throw new Error("Failed to credit wallet");
  }

  await WalletTransaction.create({
    walletId: wallet._id,
    userId,
    type: "CREDIT",
    reason,
    amount,
    description,
    referenceId,
    balanceBefore,
    balanceAfter: updatedWallet.balance,
  });

  return updatedWallet;
};

export const debitWallet = async (
  userId: string,
  amount: number,
  reason: TransactionReason,
  description: string,
  referenceId?: string,
  session?: mongoose.ClientSession
) => {
  const wallet = await getOrCreateWallet(userId);

  if (wallet.balance < amount) {
    throw new Error("Insufficient wallet balance");
  }

  const balanceBefore = wallet.balance;

  const updatedWallet = await Wallet.findOneAndUpdate(
    { userId, balance: { $gte: amount } },
    { $inc: { balance: -amount } },
    { returnDocument: "after", session }
  );

  if (!updatedWallet) {
    throw new Error("Insufficient wallet balance");
  }

  await WalletTransaction.create(
    [
      {
        walletId: wallet._id,
        userId,
        type: "DEBIT",
        reason,
        amount,
        description,
        referenceId,
        balanceBefore,
        balanceAfter: updatedWallet.balance,
      },
    ],
    { session }
  );

  return updatedWallet;
};

// Initialize a Paystack transaction to fund the wallet
export const initializeWalletFunding = async (userId: string, email: string, amount: number) => {
  if (amount < 100) {
    throw new Error("Minimum funding amount is ₦100");
  }

  const reference = `wallet_${userId}_${Date.now()}`;

  const response = await fetch(`${paystackConfig.baseUrl}/transaction/initialize`, {
    method: "POST",
    headers: paystackConfig.headers,
    body: JSON.stringify({
      email,
      amount: amount * 100, // Paystack uses kobo
      reference,
      callback_url: `${env.frontendUrl}/wallet/fund/callback`,
      metadata: {
        type: "WALLET_FUNDING",
        userId,
      },
    }),
  });

  const data = await response.json();

  if (!data.status) {
    throw new Error(data.message || "Failed to initialize payment");
  }

  return {
    authorization_url: data.data.authorization_url,
    reference: data.data.reference,
    access_code: data.data.access_code,
  };
};

// Verify a Paystack wallet funding transaction
export const verifyWalletFunding = async (reference: string) => {
  const response = await fetch(`${paystackConfig.baseUrl}/transaction/verify/${reference}`, {
    method: "GET",
    headers: paystackConfig.headers,
  });

  const data = await response.json();

  if (!data.status || data.data.status !== "success") {
    throw new Error("Payment verification failed");
  }

  const { metadata, amount } = data.data;

  if (metadata?.type !== "WALLET_FUNDING") {
    throw new Error("Invalid transaction type");
  }

  const userId = metadata.userId;
  const amountInNaira = amount / 100;

  // Idempotency key — Paystack's transaction id is globally unique.
  // The unique index on WalletTransaction.referenceId guarantees we can never
  // double-credit even under concurrent webhook + verify calls; we still do
  // a fast pre-check to avoid burning the credit path on a known dupe.
  const referenceId = String(data.data.id);

  const existing = await WalletTransaction.findOne({ referenceId });
  if (existing) {
    throw new Error("Transaction already processed");
  }

  let wallet;
  try {
    wallet = await creditWallet(
      userId,
      amountInNaira,
      "TOP_UP",
      `Wallet top-up via Paystack (ref: ${reference})`,
      referenceId
    );
  } catch (err: any) {
    // Race: another concurrent verify slipped in between our pre-check
    // and the create. The unique index rejected this insert.
    if (err?.code === 11000) {
      throw new Error("Transaction already processed");
    }
    throw err;
  }

  // Fire-and-forget funding confirmation email
  User.findById(userId)
    .then((user) => {
      if (user) {
        return sendWalletFundedEmail({
          to: user.email,
          name: user.name,
          amount: amountInNaira,
          newBalance: wallet.balance,
        });
      }
    })
    .catch((err) => console.error("sendWalletFundedEmail failed:", err));

  return { balance: wallet.balance };
};
