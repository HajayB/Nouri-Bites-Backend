import { Request, Response } from "express";
import {
  initializeCheckout,
  verifyPayment,
  handleWebhook,
  getUserPayments,
  getPaymentByReference,
  getPaymentStatusByReference,
  checkoutWithWallet,
} from "../services/paymentService";

export const initializeCheckoutController = async (req: Request, res: Response) => {
  try {
    if (!req.cartOwner) {
      return res.status(500).json({ success: false, message: "Cart owner not resolved" });
    }

    const { customerName, customerEmail, deliveryAddress } = req.body;

    if (!customerName || !customerEmail || !deliveryAddress) {
      return res.status(400).json({
        success: false,
        message: "customerName, customerEmail, and deliveryAddress are required",
      });
    }

    const result = await initializeCheckout({
      cartOwner: req.cartOwner,
      customerName,
      customerEmail,
      deliveryAddress,
    });

    res.status(200).json({ success: true, data: result });
  } catch (err: any) {
    const status = err.message.includes("empty") ? 400 : 500;
    res.status(status).json({ success: false, message: err.message });
  }
};

export const walletCheckoutController = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Login required" });
    }

    const { customerName, customerEmail, deliveryAddress } = req.body;

    if (!customerName || !customerEmail || !deliveryAddress) {
      return res.status(400).json({
        success: false,
        message: "customerName, customerEmail, and deliveryAddress are required",
      });
    }

    const result = await checkoutWithWallet({
      userId,
      customerName,
      customerEmail,
      deliveryAddress,
    });

    res.status(200).json({ success: true, data: result });
  } catch (err: any) {
    const status =
      err.message?.includes("empty") || err.message?.includes("Insufficient")
        ? 400
        : 500;
    res.status(status).json({ success: false, message: err.message });
  }
};

export const verifyPaymentController = async (req: Request, res: Response) => {
  try {
    const reference = req.params.reference as string;

    if (!reference) {
      return res.status(400).json({ success: false, message: "Reference is required" });
    }

    const result = await verifyPayment(reference);
    res.status(200).json({ success: true, data: result });
  } catch (err: any) {
    const status = err.message.includes("not found") ? 404 : 400;
    res.status(status).json({ success: false, message: err.message });
  }
};

export const webhookController = async (req: Request, res: Response) => {
  console.log("[paystack-webhook] hit", {
    ip: req.ip,
    hasSignature: !!req.headers["x-paystack-signature"],
    isBuffer: Buffer.isBuffer(req.body),
  });
  try {
    const signature = req.headers["x-paystack-signature"] as string;

    if (!signature) {
      console.warn("[paystack-webhook] missing signature header");
      return res.status(400).json({ message: "Missing signature" });
    }

    await handleWebhook(req.body, signature);
    res.status(200).json({ message: "ok" });
  } catch (err: any) {
    console.error("[paystack-webhook] error:", err.message);
    res.status(400).json({ message: err.message });
  }
};

export const getUserPaymentsController = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;

    const result = await getUserPayments(userId, page, limit);
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getPaymentStatusController = async (req: Request, res: Response) => {
  try {
    const reference = req.params.reference as string;

    if (!reference) {
      return res.status(400).json({ success: false, message: "Reference is required" });
    }

    const result = await getPaymentStatusByReference(reference);
    res.status(200).json({ success: true, data: result });
  } catch (err: any) {
    const status = err.message?.includes("not found") ? 404 : 500;
    res.status(status).json({ success: false, message: err.message });
  }
};

export const getPaymentByReferenceController = async (req: Request, res: Response) => {
  try {
    const reference = req.params.reference as string;
    const payment = await getPaymentByReference(reference);
    res.status(200).json({ success: true, data: payment });
  } catch (err: any) {
    const status = err.message.includes("not found") ? 404 : 500;
    res.status(status).json({ success: false, message: err.message });
  }
};
