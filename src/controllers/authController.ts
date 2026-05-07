import { Request, Response } from "express";
import { registerSchema, loginSchema } from "../validation/authValidation";
import {
  registerUser,
  loginUser,
  handleGoogleUser,
  rotateRefreshToken,
  logoutUser,
  changePassword,
  resetPasswordLink,
  resetPassword,
  mergeGuestCartOnLogin,
  verifyEmailService, resendVerificationEmailService
} from "../services/authService";
import { User } from "../models/userModel";
import { env } from "../config/env";
import {accessCookieOptions, refreshCookieOptions} from "../utils/cookieOptions";
const ACCESS_TOKEN_COOKIE = "accessToken";
const REFRESH_TOKEN_COOKIE = "refreshToken";



export const register = async (req: Request, res: Response) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const { user, accessToken, refreshToken } = await registerUser(
      parsed.name,
      parsed.email,
      parsed.password
    );

    // Migrate any guest cart items into the new user account
    await mergeGuestCartOnLogin(req.cookies?.guestId, user._id.toString());
    res.clearCookie("guestId");

    res.cookie(ACCESS_TOKEN_COOKIE, accessToken, accessCookieOptions);
    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, refreshCookieOptions);

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: {
        user: { id: user._id, name: user.name, email: user.email },
      },
    });
  } catch (error: any) {
    if (error.name === "ZodError") {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: error.errors,
      });
      return;
    }

    if (error.message === "User with this email already exists") {
      res.status(409).json({ success: false, message: error.message });
      return;
    }

    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const verifyEmail = async (req: Request, res: Response) => {
  try {
    const token = req.query.token as string;
    const result = await verifyEmailService(token);
    res.json({ success: true, message: result.message });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || "Verification failed" });
  }
};

export const resendVerificationEmail = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    await resendVerificationEmailService(email);
    res.json({ success: true, message: "Verification email resent successfully" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const { user, accessToken, refreshToken } = await loginUser(
      parsed.email,
      parsed.password
    );

    // Migrate any guest cart items into the logged-in account
    await mergeGuestCartOnLogin(req.cookies?.guestId, user._id.toString());
    res.clearCookie("guestId");

    res.cookie(ACCESS_TOKEN_COOKIE, accessToken, accessCookieOptions);
    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, refreshCookieOptions);

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user: { id: user._id, name: user.name, email: user.email },
      },
    });
  } catch (error: any) {
    if (error.name === "ZodError") {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: error.errors,
      });
      return;
    }

    if (
      error.message === "Invalid email or password" ||
      error.message.includes("Google sign-in")
    ) {
      res.status(401).json({ success: false, message: error.message });
      return;
    }

    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const refresh = async (req: Request, res: Response) => {
  try {
    const token = req.cookies?.[REFRESH_TOKEN_COOKIE];

    if (!token) {
      res.status(401).json({ success: false, message: "No refresh token provided" });
      return;
    }

    const { user ,accessToken, refreshToken } = await rotateRefreshToken(token);

    res.cookie(ACCESS_TOKEN_COOKIE, accessToken, accessCookieOptions);
    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, refreshCookieOptions)

    res.status(200).json({
      success: true,
      user,
      message: "Token refreshed successfully",
    });
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired refresh token" });
  }
};

export const logout = async (req: Request, res: Response) => {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (refreshToken) {
      await logoutUser(refreshToken);
    }
    // res.clearCookie("accessToken");
    // res.clearCookie("refreshToken");

    res.json({ success: true,message: "Logged out successfully" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

interface AuthUser {
  userId: string;
  email: string;
  role: "ADMIN" | "USER";
}
export const googleCallback = async (req: Request, res: Response) => {
  try {
    const authUser = req.user as AuthUser;

    const user = await User.findById(authUser.userId);

    if (!user) {
      res.redirect(`${env.frontendUrl}/login?error=auth_failed`);
      return;
    }

    const { accessToken, refreshToken } = await handleGoogleUser(user);

    // Migrate any guest cart items into the Google-authenticated account
    await mergeGuestCartOnLogin(req.cookies?.guestId, user._id.toString());
    res.clearCookie("guestId");

    res.cookie(ACCESS_TOKEN_COOKIE, accessToken, accessCookieOptions);
    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, refreshCookieOptions);

    res.redirect(`${env.frontendUrl}/auth/callback`);
  } catch {
    res.redirect(`${env.frontendUrl}/login?error=auth_failed`);
  }
};

export const getMe = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const user = await User.findById(userId).select(
      "name email phoneNumber deliveryAddresses defaultAddressIndex profileImage isVerified"
    );

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    res.status(200).json({
      success: true,
      data: {
        user: {
          userId: user._id.toString(),
          name: user.name,
          email: user.email,
          phoneNumber: user.phoneNumber,
          profileImage: user.profileImage,
          isVerified: user.isVerified,
          deliveryAddresses: user.deliveryAddresses,
          defaultAddressIndex: user.defaultAddressIndex,
        },
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const addDeliveryAddressController = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = req.user!.userId;
    const { label, street, city, state, zipCode, phoneNumber, setAsDefault } =
      req.body ?? {};

    if (!street || !city || !state || !zipCode) {
      return res.status(400).json({
        success: false,
        message: "street, city, state and zipCode are required",
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    user.deliveryAddresses.push({
      label: label || "Home",
      street,
      city,
      state,
      zipCode,
    });

    if (setAsDefault || user.deliveryAddresses.length === 1) {
      user.defaultAddressIndex = user.deliveryAddresses.length - 1;
    }

    if (phoneNumber && !user.phoneNumber) {
      user.phoneNumber = phoneNumber;
    }

    await user.save();

    res.status(200).json({
      success: true,
      data: {
        deliveryAddresses: user.deliveryAddresses,
        defaultAddressIndex: user.defaultAddressIndex,
        phoneNumber: user.phoneNumber,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const changePasswordController = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = req.user!.userId;

    const result = await changePassword({
      userId: userId,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
    });

    res.json({ success: true, message: "Password changed successfully", result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const sendResetLinkController = async (
  req: Request,
  res: Response
) => {
  try {
    const { email } = req.body;

    const result = await resetPasswordLink({ to: email });

    res.json({ success: true, message: "Reset link sent successfully", result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const resetPasswordController = async (
  req: Request,
  res: Response
) => {
  try {
    const token = req.query.token as string;
    const { newPassword, confirmPassword } = req.body;

    const result = await resetPassword({
      token,
      newPassword,
      confirmPassword,
    });

    res.json({ success: true, message: "Password reset successfully", result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};