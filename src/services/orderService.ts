import { Order } from "../models/orderModel";
import { Payment } from "../models/paymentModel";
import { creditWallet } from "./walletService";
import { sendOrderCancelledEmail } from "./emailService";

const CANCELLABLE_STATUSES = ["PENDING", "CONFIRMED"] as const;


export const cancelOrder = async (orderId: string, userId: string) => {
  const order = await Order.findById(orderId);

  if (!order) {
    throw new Error("Order not found");
  }

  if (!order.userId || order.userId.toString() !== userId) {
    throw new Error("You can only cancel your own orders");
  }

  if (!CANCELLABLE_STATUSES.includes(order.status as any)) {
    throw new Error(
      `Order cannot be cancelled. Only orders with status PENDING or CONFIRMED can be cancelled`
    );
  }

  // Update order status to CANCELLED
  const updatedOrder = await Order.findByIdAndUpdate(
    orderId,
    { status: "CANCELLED" },
    { returnDocument: "after" }
  ).select("-__v");

  // Check if there's a successful payment to refund
  const payment = await Payment.findOne({ orderId, status: "SUCCESS" });

  if (payment) {
    // Mark payment as refunded
    await Payment.findByIdAndUpdate(payment._id, { status: "REFUNDED" });

    // Credit the refund to the user's wallet
    await creditWallet(
      userId,
      payment.amount,
      "REFUND",
      `Refund for cancelled order #${orderId}`,
      payment._id.toString()
    );
  }

  // Notify customer of cancellation + refund
  if (updatedOrder?.customerEmail) {
    sendOrderCancelledEmail({
      to: updatedOrder.customerEmail,
      order: updatedOrder as any,
      refundAmount: payment?.amount || 0,
    }).catch((err) => console.error("sendOrderCancelledEmail failed:", err));
  }

  return {
    order: updatedOrder,
    refunded: !!payment,
    refundAmount: payment?.amount || 0,
  };
};

export const getUserOrders = async (userId: string, page = 1, limit = 10, status?: string) => {
  const skip = (page - 1) * limit;

  const query: Record<string, any> = { userId };
  if (status) {
    query.status = status.toUpperCase();
  }

  const [orders, total] = await Promise.all([
    Order.find(query)
      .select("-__v")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Order.countDocuments(query),
  ]);

  return {
    data: orders,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getOrderById = async (orderId: string, userId: string) => {
  const order = await Order.findById(orderId).select("-__v");

  if (!order) {
    throw new Error("Order not found");
  }

  if (!order.userId || order.userId.toString() !== userId) {
    throw new Error("You can only view your own orders");
  }

  return order;
};

