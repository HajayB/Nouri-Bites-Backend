import { Payment } from "../models/paymentModel";
import { Order } from "../models/orderModel";
import { Cart } from "../models/cartModel";
import { paystackConfig } from "../config/paystack";
import { env } from "../config/env";
import { sendOrderConfirmationEmail, sendNewOrderAdminEmail } from "./emailService";
import type { CartOwner } from "../middleware/identifyCartOwner";
import mongoose from "mongoose";
import { debitWallet, getOrCreateWallet } from "./walletService";

interface CheckoutInput {
  cartOwner: CartOwner;
  customerName: string;
  customerEmail: string;
  deliveryAddress: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    phoneNumber: string;
  };
}

export const initializeCheckout = async (input: CheckoutInput) => {
  const { cartOwner, customerName, customerEmail, deliveryAddress } = input;

  const ownerFilter =
    cartOwner.type === "user"
      ? { userId: cartOwner.userId }
      : { guestId: cartOwner.guestId };

  const cartItems = await Cart.find(ownerFilter).populate("menuId", "name price");

  if (cartItems.length === 0) {
    throw new Error("Cart is empty");
  }

  const items = cartItems.map((item) => {
    const menu = item.menuId as any;
    return {
      menuId: menu._id,
      name: menu.name,
      // Charge what the user actually saw when they added it.
      price: item.priceAtAdd,
      quantity: item.quantity,
    };
  });

  const totalPrice = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const [order] = await Order.create(
      [
        {
          userId: cartOwner.type === "user" ? cartOwner.userId : undefined,
          guestId: cartOwner.type === "guest" ? cartOwner.guestId : undefined,
          customerName,
          customerEmail,
          deliveryAddress,
          items,
          totalPrice,
          isGuest: cartOwner.type === "guest",
          status: "PENDING",
        },
      ],
      { session }
    );

    const reference = `pay_${order._id}_${Date.now()}`;

    const [payment] = await Payment.create(
      [
        {
          userId: cartOwner.type === "user" ? cartOwner.userId : undefined,
          orderId: order._id,
          amount: totalPrice,
          email: customerEmail,
          reference,
          status: "PENDING",
          isGuest: cartOwner.type === "guest",
        },
      ],
      { session }
    );

    // Initialize Paystack transaction
    const response = await fetch(`${paystackConfig.baseUrl}/transaction/initialize`, {
      method: "POST",
      headers: paystackConfig.headers,
      body: JSON.stringify({
        email: customerEmail,
        amount: totalPrice * 100, // Paystack uses kobo
        reference,
        callback_url: `${env.paystack.paystack_callback_url}`,
        metadata: {
          type: "ORDER_PAYMENT",
          orderId: order._id.toString(),
          paymentId: payment._id.toString(),
        },
      }),
    });

    const data = await response.json();

    if (!data.status) {
      throw new Error(data.message || "Failed to initialize payment");
    }

    await session.commitTransaction();

    return {
      authorization_url: data.data.authorization_url,
      reference: data.data.reference,
      access_code: data.data.access_code,
      orderId: order._id,
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

interface WalletCheckoutInput {
  userId: string;
  customerEmail: string;
  customerName: string;
  deliveryAddress: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    phoneNumber: string;
  };
}

export const checkoutWithWallet = async (input: WalletCheckoutInput) => {
  const { userId, customerName, customerEmail, deliveryAddress } = input;

  const cartItems = await Cart.find({ userId }).populate("menuId", "name price");
  if (cartItems.length === 0) {
    throw new Error("Cart is empty");
  }

  const items = cartItems.map((item) => {
    const menu = item.menuId as any;
    return {
      menuId: menu._id,
      name: menu.name,
      // Charge what the user actually saw when they added it.
      price: item.priceAtAdd,
      quantity: item.quantity,
    };
  });

  const totalPrice = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const wallet = await getOrCreateWallet(userId);
  if (wallet.balance < totalPrice) {
    throw new Error("Insufficient wallet balance");
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const [order] = await Order.create(
      [
        {
          userId,
          customerName,
          customerEmail,
          deliveryAddress,
          items,
          totalPrice,
          isGuest: false,
          status: "CONFIRMED",
        },
      ],
      { session }
    );

    const reference = `wallet_${order._id}_${Date.now()}`;

    const [payment] = await Payment.create(
      [
        {
          userId,
          orderId: order._id,
          amount: totalPrice,
          email: customerEmail,
          reference,
          status: "SUCCESS",
          isGuest: false,
        },
      ],
      { session }
    );

    await debitWallet(
      userId,
      totalPrice,
      "ORDER_PAYMENT",
      `Payment for order #${order._id}`,
      payment._id.toString(),
      session
    );

    await Cart.deleteMany({ userId }, { session });

    await session.commitTransaction();

    sendOrderConfirmationEmail({
      to: customerEmail,
      order: order as any,
    }).catch((err) => console.error("sendOrderConfirmationEmail failed:", err));

    sendNewOrderAdminEmail({ order: order as any }).catch((err) =>
      console.error("sendNewOrderAdminEmail failed:", err)
    );

    return { order, payment, reference };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

export const verifyPayment = async (reference: string) => {
  const payment = await Payment.findOne({ reference });
  if (!payment) {
    throw new Error("Payment not found");
  }

  if (payment.status === "SUCCESS") {
    return { message: "Payment already verified", payment };
  }

  const response = await fetch(
    `${paystackConfig.baseUrl}/transaction/verify/${reference}`,
    { method: "GET", headers: paystackConfig.headers }
  );

  const data = await response.json();

  if (!data.status || data.data.status !== "success") {
    await Payment.findByIdAndUpdate(payment._id, { status: "FAILED" });
    await Order.findByIdAndUpdate(payment.orderId, { status: "FAILED" });
    throw new Error("Payment verification failed");
  }

  await Payment.findByIdAndUpdate(payment._id, { status: "SUCCESS" });
  const order = await Order.findByIdAndUpdate(
    payment.orderId,
    { status: "CONFIRMED" },
    { returnDocument: "after" }
  );

  // Clear the cart after successful payment
  if (order) {
    if (order.userId) {
      await Cart.deleteMany({ userId: order.userId });
    } else if (order.guestId) {
      await Cart.deleteMany({ guestId: order.guestId });
    }

    // Send confirmation email (fire-and-forget)
    sendOrderConfirmationEmail({
      to: order.customerEmail,
      order: order as any,
    }).catch((err) => console.error("sendOrderConfirmationEmail failed:", err));

    // Notify admin of the new (paid) order
    sendNewOrderAdminEmail({ order: order as any }).catch((err) =>
      console.error("sendNewOrderAdminEmail failed:", err)
    );
  }

  return { message: "Payment verified", payment, order };
};

export const handleWebhook = async (rawBody: Buffer, signature: string) => {
  console.log("[paystack-webhook] received", { bytes: rawBody.length });

  const crypto = await import("crypto");
  const hash = crypto
    .createHmac("sha512", env.paystack.secretKey)
    .update(rawBody)
    .digest("hex");

  if (hash !== signature) {
    console.error("[paystack-webhook] signature mismatch");
    throw new Error("Invalid webhook signature");
  }

  const event = JSON.parse(rawBody.toString());
  console.log("[paystack-webhook] event", {
    event: event.event,
    reference: event.data?.reference,
  });

  if (event.event === "charge.success") {
    const { reference } = event.data;
    const payment = await Payment.findOne({ reference });

    if (!payment) {
      console.warn("[paystack-webhook] no payment for reference", reference);
      return;
    }

    if (payment.status !== "PENDING") {
      console.log("[paystack-webhook] payment already processed", {
        reference,
        status: payment.status,
      });
      return;
    }

    await Payment.findByIdAndUpdate(payment._id, { status: "SUCCESS" });
    const order = await Order.findByIdAndUpdate(
      payment.orderId,
      { status: "CONFIRMED" },
      { returnDocument: "after" }
    );
    console.log("[paystack-webhook] payment + order confirmed", {
      reference,
      orderId: order?._id?.toString(),
    });

    if (order) {
      if (order.userId) {
        await Cart.deleteMany({ userId: order.userId });
      } else if (order.guestId) {
        await Cart.deleteMany({ guestId: order.guestId });
      }

      sendOrderConfirmationEmail({
        to: order.customerEmail,
        order: order as any,
      }).catch((err) => console.error("sendOrderConfirmationEmail failed:", err));

      sendNewOrderAdminEmail({ order: order as any }).catch((err) =>
        console.error("sendNewOrderAdminEmail failed:", err)
      );
    }
  }
};

export const getUserPayments = async (userId: string, page = 1, limit = 10) => {
  const skip = (page - 1) * limit;

  const [payments, total] = await Promise.all([
    Payment.find({ userId })
      .select("-__v")
      .populate("orderId", "customerName items status")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Payment.countDocuments({ userId }),
  ]);

  return {
    data: payments,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

/**
 * Public, read-only status lookup by reference. No Paystack call, no mutations.
 * Used by the client-side callback page to poll for webhook completion.
 */
export const getPaymentStatusByReference = async (reference: string) => {
  const payment = await Payment.findOne({ reference }).select(
    "status reference amount orderId"
  );
  if (!payment) {
    throw new Error("Payment not found");
  }

  const order = await Order.findById(payment.orderId).select(
    "status customerName customerEmail totalPrice items"
  );

  return {
    payment: {
      reference: payment.reference,
      status: payment.status,
      amount: payment.amount,
    },
    order,
  };
};

export const getPaymentByReference = async (reference: string) => {
  const payment = await Payment.findOne({ reference })
    .select("-__v")
    .populate("orderId");
  if (!payment) {
    throw new Error("Payment not found");
  }
  return payment;
};
