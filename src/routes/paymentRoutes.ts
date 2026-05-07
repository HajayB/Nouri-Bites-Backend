import { Router } from "express";
import { authenticate } from "../middleware/authenticate";
import { identifyCartOwner } from "../middleware/identifyCartOwner";
import {
  initializeCheckoutController,
  verifyPaymentController,
  webhookController,
  getUserPaymentsController,
  getPaymentByReferenceController,
  getPaymentStatusController,
  walletCheckoutController,
} from "../controllers/paymentController";

const router = Router();

// Webhook — raw body handled in app.ts, no auth needed
router.post("/webhook", webhookController);

// Checkout — works for both guests and logged-in users
router.post("/checkout", identifyCartOwner, initializeCheckoutController);

// Wallet checkout — logged-in users only, charges wallet directly
router.post("/checkout/wallet", authenticate, walletCheckoutController);

// Verify payment — reconciliation tool (hits Paystack). Webhook is the source of truth.
router.get("/verify/:reference", verifyPaymentController);

// Public read-only status lookup — polled by the client callback page.
router.get("/status/:reference", getPaymentStatusController);

// Authenticated routes
router.get("/", authenticate, getUserPaymentsController);
router.get("/reference/:reference", authenticate, getPaymentByReferenceController);

export default router;
