import { resend, emailConfig } from "../config/email";
import { EmailFailure } from "../models/emailFailureModel";

/* ------------------------------------------------------------------ */
/* Core send wrapper                                                   */
/* ------------------------------------------------------------------ */

interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Send an email through Resend.
 *
 * Wraps the raw call with one immediate retry (covers transient Resend or
 * network blips) and, on permanent failure, records the attempt to
 * `EmailFailure` so we can audit and retry later. We still throw after
 * logging — callers that already do `.catch(console.error)` get the same
 * behaviour they had before, now with a paper trail attached.
 */
export const sendEmail = async ({ to, subject, html }: SendEmailInput) => {
  let lastErr: any;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await resend.emails.send({
        from: emailConfig.EMAIL_FROM,
        to,
        subject,
        html,
      });
      return;
    } catch (err) {
      lastErr = err;
      if (attempt === 1) await sleep(400);
    }
  }

  EmailFailure.create({
    to,
    subject,
    errorMessage: lastErr?.message ?? String(lastErr),
    errorName: lastErr?.name,
    attempts: 2,
  }).catch((logErr) =>
    console.error("EmailFailure.create failed:", logErr)
  );

  throw lastErr;
};

/* ------------------------------------------------------------------ */
/* Shared layout helpers                                               */
/* ------------------------------------------------------------------ */

const BRAND = "Nouri Bites";

const layout = (title: string, body: string) => `
  <div style="font-family:Arial,sans-serif;background:#f7f7f7;padding:24px;">
    <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 2px 8px rgba(0,0,0,0.05);">
      <h1 style="margin:0 0 16px 0;color:#1a1a1a;font-size:22px;">${title}</h1>
      ${body}
      <hr style="border:none;border-top:1px solid #eee;margin:32px 0 16px;"/>
      <p style="font-size:12px;color:#888;margin:0;">© ${new Date().getFullYear()} ${BRAND}. All rights reserved.</p>
    </div>
  </div>
`;

const formatMoney = (amount: number) => `₦${amount.toLocaleString()}`;

type OrderItem = { name: string; price: number; quantity: number };
type OrderLike = {
  _id?: any;
  items: OrderItem[];
  totalPrice: number;
  deliveryAddress?: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    phoneNumber?: string;
  };
  customerName?: string;
  customerEmail?: string;
};

const renderItemsTable = (items: OrderItem[]) => `
  <table style="width:100%;border-collapse:collapse;margin-top:12px;">
    <thead>
      <tr style="background:#fafafa;">
        <th style="text-align:left;padding:8px;border-bottom:1px solid #eee;">Item</th>
        <th style="text-align:center;padding:8px;border-bottom:1px solid #eee;">Qty</th>
        <th style="text-align:right;padding:8px;border-bottom:1px solid #eee;">Price</th>
      </tr>
    </thead>
    <tbody>
      ${items
        .map(
          (i) => `
        <tr>
          <td style="padding:8px;border-bottom:1px solid #f0f0f0;">${i.name}</td>
          <td style="padding:8px;border-bottom:1px solid #f0f0f0;text-align:center;">${i.quantity}</td>
          <td style="padding:8px;border-bottom:1px solid #f0f0f0;text-align:right;">${formatMoney(i.price * i.quantity)}</td>
        </tr>`
        )
        .join("")}
    </tbody>
  </table>
`;

/* ------------------------------------------------------------------ */
/* Auth emails                                                         */
/* ------------------------------------------------------------------ */


/* ------------------------------------------------------------------ */
/* Email Verification emails                                           */
/* ------------------------------------------------------------------ */

export const sendVerificationEmail = async ({
  to,
  name,
  token,
}: {
  to: string;
  name: string;
  token: string;
}) => {
  const verificationLink = `${emailConfig.FrontendUrl}/verify-email?token=${token}`;
  console.log("Verification link:", verificationLink); // Log the verification link for debugging
  await sendEmail({
    to,
    subject: "Verify your email address",
    html: layout(
      "Please verify your email",
      `
        <p>Hi ${name},</p>
        <p>Thanks for registering with ${BRAND}! Please verify your email address by clicking the button below:</p>
        <p>
          <a href="${verificationLink}"
             style="display:inline-block;padding:12px 24px;background:#f44336;color:#fff;text-decoration:none;border-radius:6px;">
            Verify email
          </a>
        </p>
        <p>If you didn't create an account, no further action is needed.</p>
      `
    ),
  });
};

// Resend verification email
export const resendVerificationEmail = async ({
  to,
  name,
  token,
}: {
  to: string;
  name: string;
  token: string;
}) => {
  await sendVerificationEmail({ to, name, token });
  return token;
};

//send welcome email (after successful registration)
export const sendWelcomeEmail = async ({
  to,
  name,
}: {
  to: string;
  name: string;
}) => {
  await sendEmail({
    to,
    subject: `Welcome to ${BRAND}, ${name}! 🍽️`,
    html: layout(
      `Welcome to ${BRAND}, ${name}!`,
      `
        <p>We're excited to have you. Your account is ready — order your favourite meals, track deliveries and manage your wallet right from your dashboard.</p>
        <p>
          <a href="${emailConfig.FrontendUrl}/menu"
             style="display:inline-block;padding:12px 24px;background:#f44336;color:#fff;text-decoration:none;border-radius:6px;margin-top:12px;">
            Explore the menu
          </a>
        </p>
      `
    ),
  });
};

interface SendResetEmail {
  to: string;
  token: string;
}
export const resetPasswordEmail = async ({ to, token }: SendResetEmail) => {
  const resetLink = `${emailConfig.FrontendUrl}/reset-password?token=${token}`;
  try {
    await sendEmail({
      to,
      subject: "Reset your password",
      html: layout(
        "Password reset",
        `
          <p>You requested a password reset. Click the button below to set a new password. If you didn't make this request, ignore this email.</p>
          <p>
            <a href="${resetLink}"
               style="display:inline-block;padding:12px 24px;background:#f44336;color:#fff;text-decoration:none;border-radius:6px;">
              Reset password
            </a>
          </p>
          <p style="font-size:12px;color:#666;">If the button doesn't work, paste this into your browser:</p>
          <p style="font-size:12px;word-break:break-all;">${resetLink}</p>
        `
      ),
    });
  } catch (err) {
    console.error("Resend Email Error:", err);
    throw new Error("Could not send password reset email");
  }
};

export const sendPasswordChangedEmail = async ({
  to,
  name,
}: {
  to: string;
  name: string;
}) => {
  await sendEmail({
    to,
    subject: "Your password was changed",
    html: layout(
      "Password changed",
      `
        <p>Hi ${name},</p>
        <p>This is a confirmation that the password for your ${BRAND} account was just changed.</p>
        <p>If this wasn't you, please reset your password immediately or contact support.</p>
      `
    ),
  });
};



/* ------------------------------------------------------------------ */
/* Order emails                                                        */
/* ------------------------------------------------------------------ */

export const sendOrderConfirmationEmail = async ({
  to,
  order,
}: {
  to: string;
  order: OrderLike;
}) => {
  const addr = order.deliveryAddress;
  await sendEmail({
    to,
    subject: `Order confirmed — #${order._id}`,
    html: layout(
      "Thanks for your order!",
      `
        <p>Hi ${order.customerName ?? "there"}, we've received your order and it's now being processed.</p>
        <p><strong>Order ID:</strong> ${order._id}</p>
        ${renderItemsTable(order.items)}
        <p style="text-align:right;margin-top:16px;font-size:16px;">
          <strong>Total: ${formatMoney(order.totalPrice)}</strong>
        </p>
        ${
          addr
            ? `<p style="margin-top:16px;"><strong>Delivery to:</strong><br/>
                 ${addr.street}, ${addr.city}, ${addr.state} ${addr.zipCode}
                 ${addr.phoneNumber ? `<br/>📞 ${addr.phoneNumber}` : ""}
               </p>`
            : ""
        }
        <p>We'll email you again when your order status changes.</p>
      `
    ),
  });
};

export const sendOrderStatusUpdateEmail = async ({
  to,
  order,
  newStatus,
}: {
  to: string;
  order: OrderLike;
  newStatus: string;
}) => {
  const messages: Record<string, string> = {
    CONFIRMED: "Your order has been confirmed and will be prepared shortly.",
    PREPARING: "Good news — we're preparing your order right now.",
    SHIPPED: "Your order is on the way! 🛵",
    DELIVERED: "Your order has been delivered. Enjoy your meal! 🎉",
    FAILED:
      "Unfortunately, your order could not be completed. If you were charged, a refund has been issued to your wallet.",
  };

  await sendEmail({
    to,
    subject: `Order #${order._id} — ${newStatus}`,
    html: layout(
      `Order ${newStatus.toLowerCase()}`,
      `
        <p>${messages[newStatus] ?? `Your order status is now: ${newStatus}`}</p>
        <p><strong>Order ID:</strong> ${order._id}</p>
        ${renderItemsTable(order.items)}
        <p style="text-align:right;margin-top:16px;font-size:16px;">
          <strong>Total: ${formatMoney(order.totalPrice)}</strong>
        </p>
      `
    ),
  });
};

export const sendOrderCancelledEmail = async ({
  to,
  order,
  refundAmount,
}: {
  to: string;
  order: OrderLike;
  refundAmount: number;
}) => {
  await sendEmail({
    to,
    subject: `Order cancelled — #${order._id}`,
    html: layout(
      "Order cancelled",
      `
        <p>Your order <strong>#${order._id}</strong> has been cancelled.</p>
        ${
          refundAmount > 0
            ? `<p>We've credited <strong>${formatMoney(refundAmount)}</strong> back to your ${BRAND} wallet.</p>`
            : `<p>No payment was taken, so nothing has been charged.</p>`
        }
        ${renderItemsTable(order.items)}
      `
    ),
  });
};

/* ------------------------------------------------------------------ */
/* Wallet emails                                                       */
/* ------------------------------------------------------------------ */

export const sendWalletFundedEmail = async ({
  to,
  name,
  amount,
  newBalance,
}: {
  to: string;
  name: string;
  amount: number;
  newBalance: number;
}) => {
  await sendEmail({
    to,
    subject: `Wallet funded — ${formatMoney(amount)}`,
    html: layout(
      "Wallet top-up successful",
      `
        <p>Hi ${name},</p>
        <p>We've successfully added <strong>${formatMoney(amount)}</strong> to your ${BRAND} wallet.</p>
        <p><strong>New balance:</strong> ${formatMoney(newBalance)}</p>
      `
    ),
  });
};

/* ------------------------------------------------------------------ */
/* Admin-facing emails (sent from the user backend)                    */
/* ------------------------------------------------------------------ */

export const sendNewOrderAdminEmail = async ({ order }: { order: OrderLike }) => {
  await sendEmail({
    to: emailConfig.ADMIN_EMAIL,
    subject: `🛎️ New order received — #${order._id}`,
    html: layout(
      "New order received",
      `
        <p><strong>Customer:</strong> ${order.customerName ?? "Guest"} (${order.customerEmail ?? "n/a"})</p>
        <p><strong>Order ID:</strong> ${order._id}</p>
        ${renderItemsTable(order.items)}
        <p style="text-align:right;margin-top:16px;font-size:16px;">
          <strong>Total: ${formatMoney(order.totalPrice)}</strong>
        </p>
        ${
          order.deliveryAddress
            ? `<p><strong>Deliver to:</strong> ${order.deliveryAddress.street}, ${order.deliveryAddress.city}, ${order.deliveryAddress.state} ${order.deliveryAddress.zipCode}</p>`
            : ""
        }
      `
    ),
  });
};

/* ------------------------------------------------------------------ */
/* Contact form                                                        */
/* ------------------------------------------------------------------ */

type ContactPayload = {
  name?: string;
  email: string;
  message: string;
};

export const sendContactEmail = async ({
  name,
  email,
  message,
}: ContactPayload) => {
  // Notify admin
  await resend.emails.send({
    from: emailConfig.EMAIL_FROM,
    to: emailConfig.ADMIN_EMAIL,
    subject: "📩 New contact message",
    html: layout(
      "New contact message",
      `
        <p><strong>Name:</strong> ${name || "N/A"}</p>
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Message:</strong></p>
        <p>${message}</p>
      `
    ),
  });

  // Auto-reply to sender
  await resend.emails.send({
    from: emailConfig.EMAIL_FROM,
    to: email,
    subject: "We received your message 📩",
    html: layout(
      `Thanks, ${name || "there"}!`,
      `
        <p>Thanks for reaching out to ${BRAND}. We've received your message and will get back to you shortly.</p>
        <p><strong>Your message:</strong></p>
        <p>${message}</p>
      `
    ),
  });
};


