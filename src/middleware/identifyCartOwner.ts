import { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { verifyAccessToken } from "../utils/jwt";

export type CartOwner =
  | { type: "user"; userId: string }
  | { type: "guest"; guestId: string };

declare global {
  namespace Express {
    interface Request {
      cartOwner?: CartOwner;
    }
  }
}

const GUEST_COOKIE = "guestId";
const GUEST_COOKIE_MAX_AGE = 24 * 60 * 60 * 1000; // 24h (matches guest TTL)

/**
 * Resolves the cart owner for a request.
 *
 * - Valid access token → authenticated user (no DB hit; trust the JWT).
 * - Otherwise → reads/creates a `guestId` cookie and treats as guest.
 *
 * Always populates `req.cartOwner`. Never throws 401 — guest carts are allowed.
 */
export const identifyCartOwner = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const accessToken = req.cookies?.accessToken;

    if (accessToken) {
      try {
        const decoded = verifyAccessToken(accessToken);
        if (decoded?.userId && decoded?.email) {
          req.user = {
            userId: decoded.userId,
            email: decoded.email,
            role: "USER",
          };
          req.cartOwner = { type: "user", userId: decoded.userId };
          return next();
        }
      } catch {
        // Bad/expired token — fall through to guest handling.
      }
    }

    // Guest path — read or issue a guest cookie
    let guestId = req.cookies?.[GUEST_COOKIE];

    if (!guestId) {
      guestId = crypto.randomUUID();
      res.cookie(GUEST_COOKIE, guestId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: GUEST_COOKIE_MAX_AGE,
      });
    }

    req.cartOwner = { type: "guest", guestId };
    next();
  } catch (err) {
    console.error("identifyCartOwner error:", err);
    res.status(500).json({ message: "Failed to identify cart owner" });
  }
};
