import { Request, Response } from "express";
import { cancelOrder, getUserOrders, getOrderById } from "../services/orderService";

export const cancelOrderController = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const orderId = req.params.orderId as string;

    const result = await cancelOrder(orderId, userId);

    const message = result.refunded
      ? `Order cancelled. ₦${result.refundAmount} has been refunded to your wallet`
      : "Order cancelled successfully";

    res.status(200).json({ success: true, message, data: result });
  } catch (err: any) {
    const status = err.message.includes("not found")
      ? 404
      : err.message.includes("only cancel")
        ? 403
        : err.message.includes("cannot be cancelled")
          ? 400
          : 500;

    res.status(status).json({ success: false, message: err.message });
  }
};

export const getUserOrdersController = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const status = req.query.status as string | undefined;

    const result = await getUserOrders(userId, page, limit, status);

    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getOrderByIdController = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const orderId = req.params.orderId as string;

    const order = await getOrderById(orderId, userId);

    res.status(200).json({ success: true, data: order });
  } catch (err: any) {
    const status = err.message.includes("not found")
      ? 404
      : err.message.includes("only view")
        ? 403
        : 500;

    res.status(status).json({ success: false, message: err.message });
  }
};
