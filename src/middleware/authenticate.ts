import { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../utils/jwt";

/**
 * Stateless auth: validate the JWT and trust its payload.
 *
 * We deliberately skip a `User.findById` per request — that turned every
 * authenticated request into a DB hit just to re-check `passwordChangedAt`.
 * The trade-off: a deleted user, or a user who just changed their password,
 * keeps access until their current 15-minute access token expires. We accept
 * that window because:
 *   - changePassword + resetPassword revoke ALL refresh tokens, so once the
 *     access token expires, the next /auth/refresh fails and the session ends.
 *   - User deletion is rare; if you ever add it, also revoke refresh tokens.
 */
export const authenticate = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const accessToken = req.cookies?.accessToken;

  if (!accessToken) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  let decoded: { userId: string; email: string };
  try {
    decoded = verifyAccessToken(accessToken);
  } catch (err: any) {
    if (err?.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Access token expired" });
    }
    return res.status(401).json({ message: "Access token invalid" });
  }

  if (!decoded?.userId || !decoded?.email) {
    return res.status(401).json({ message: "Access token invalid" });
  }

  req.user = {
    userId: decoded.userId,
    email: decoded.email,
    role: "USER",
  };

  next();
};
