import { Request, Response } from "express";
import {
  getWalletBalance,
  getWalletTransactions,
  initializeWalletFunding,
  verifyWalletFunding,
} from "../services/walletService";

export const getBalance = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const result = await getWalletBalance(userId);

    res.status(200).json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getTransactions = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;

    const result = await getWalletTransactions(userId, page, limit);

    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const fundWallet = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const email = req.user!.email;
    const { amount } = req.body;

    if (!amount || typeof amount !== "number" || amount < 100) {
      res.status(400).json({ success: false, message: "Amount must be at least ₦100" });
      return;
    }

    const result = await initializeWalletFunding(userId, email, amount);

    res.status(200).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const verifyFunding = async (req: Request, res: Response) => {
  try {
    const { reference } = req.query;

    if (!reference || typeof reference !== "string") {
      res.status(400).json({ success: false, message: "Reference is required" });
      return;
    }

    const result = await verifyWalletFunding(reference);

    res.status(200).json({ success: true, message: "Wallet funded successfully", data: result });
  } catch (err: any) {
    if (err.message === "Transaction already processed") {
      res.status(409).json({ success: false, message: err.message });
      return;
    }
    res.status(400).json({ success: false, message: err.message });
  }
};
