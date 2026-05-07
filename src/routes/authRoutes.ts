import { Router } from "express";
import passport from "../config/passport";
import { authenticate } from "../middleware/authenticate";
import {createRateLimiter} from "../middleware/rateLimiter";
import {
  register,
  login,
  refresh,
  logout,
  googleCallback,
  getMe,
  changePasswordController,
  sendResetLinkController,
  resetPasswordController,
  verifyEmail,
  resendVerificationEmail,
  addDeliveryAddressController,
} from "../controllers/authController";

const router = Router();

// Local auth
router.post("/register", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 5 }), register);
router.get("/verify-email", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 5 }), verifyEmail);
router.post("/resend-verification", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 5 }), resendVerificationEmail);
router.post("/login", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 5 }), login);
router.post("/refresh", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 3 }), refresh);
router.post("/logout", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 5 }), logout);

// Google OAuth
router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"], session: false })
);

router.get(
  "/google/callback",
  passport.authenticate("google", { session: false, failureRedirect: "/login" }),
  googleCallback
);

// Protected
router.get("/me", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 5 }), authenticate, getMe);
router.put("/change-password", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 5 }), authenticate, changePasswordController);
router.post("/addresses", authenticate, addDeliveryAddressController);
router.post("/reset-link", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 5 }), sendResetLinkController);
router.post("/reset-password", createRateLimiter({ windowMs: 1 * 60 * 1000, max: 5 }), resetPasswordController);


export default router;