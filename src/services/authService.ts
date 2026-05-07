import { RefreshToken } from "../models/refreshModel";
import {signAccessToken, signRefreshToken, generateEmailVerificationToken,
        verifyRefreshToken, verifyPasswordResetToken, generateResetPasswordToken,
        verifyEmailVerificationToken} from "../utils/jwt";
import { User, UserDocument } from "../models/userModel";
import {resetPasswordEmail} from "./emailService"
import {hashPassword, comparePassword} from "../utils/password";
import crypto from "crypto";
import { getOrCreateWallet } from "../services/walletService";
import { mergeGuestCartIntoUser } from "./cartService";
import { sendWelcomeEmail, sendPasswordChangedEmail, sendVerificationEmail, resendVerificationEmail } from "./emailService";
//blacklist used tokens for password reset to prevent reuse
const usedResetTokens = new Set();
interface RotateResult {
  user: any; 
  accessToken: string;
  refreshToken: string;
}
interface resetInput {
  to: string;
}
interface changePasswordInput{
  userId:string;
  currentPassword:string;
  newPassword:string;
}

interface Payload{
  email:string,
  userId:string,
}
interface ResetPasswordInput{
  token:string;
  newPassword:string;
  confirmPassword:string;
}
export const hashToken = (token: string) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

export const registerUser = async (
  name: string,
  email: string,
  password: string
) => {
  const existingUser = await User.findOne({ email: email.toLowerCase() });

  if (existingUser) {
    throw new Error("User with this email already exists");
  }

  const hashedPassword = await hashPassword(password);

  const user = await User.create({
    name,
    email: email.toLowerCase(),
    password: hashedPassword,
  });
  const wallet = await getOrCreateWallet(user._id.toString());

  // Fire-and-forget verification email
  const emailVerificationToken = generateEmailVerificationToken({ userId: user._id.toString(), email: user.email });
  sendVerificationEmail({ to: user.email, name: user.name, token: emailVerificationToken }).catch((err) =>
    console.error("sendVerificationEmail failed:", err)
  );

  const accessToken = signAccessToken({
    userId: user._id.toString(),
    email:user.email,
  });

  const refreshToken = signRefreshToken({
    userId: user._id.toString(),
    email:user.email,
  });

  await RefreshToken.create({
    tokenHash: hashToken(refreshToken),
    userId: user._id,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  const userObject = user.toObject();
  const { password: _, __v, ...safeUser } = userObject;
  return {
      user: safeUser,
      wallet,
      accessToken,
      refreshToken
  };
};

export const verifyEmailService = async (token:string)=>{
  try{
    const payload = verifyEmailVerificationToken(token) as Payload;
    if(!payload || !payload.email){
      throw new Error("Token expired or invalid")
    }
    const email = payload.email;
    const user = await User.findOne({ email: email.toLowerCase() });
    if(!user){
      throw new Error("User does not exist")
    }
    if(user.isVerified){
      return {message:"Email is already verified"}
    }
    user.isVerified = true;
    await user.save();
    sendWelcomeEmail({to:user.email, name:user.name}).catch((err)=>
      console.error("sendWelcomeEmail failed:", err)
    );
    return {message:"Email verified successfully"}
  }catch(err:any){
    throw new Error(err.message || "Email verification failed")
  }
};

export const resendVerificationEmailService = async (email:string)=>{
  const user = await User.findOne({ email: email.toLowerCase() });
  if(!user){
    throw new Error("User not found");
  }
  if(user.isVerified){
    throw new Error("Email is already verified");
  }
  const emailVerificationToken = generateEmailVerificationToken({ userId: user._id.toString(), email: user.email });
  await resendVerificationEmail({to:user.email, name:user.name, token:emailVerificationToken})
  return {message:"Verification email resent"}
}


export const loginUser = async (email: string, password: string) => {
  const user = await User.findOne({ email });

  if (!user) {
    throw new Error("Invalid email or password");
  }

  if (!user.password) {
    throw new Error("This account uses Google sign-in. Please login with Google.");
  }

  const isMatch = await comparePassword(password, user.password);

  if (!isMatch) {
    throw new Error("Invalid email or password");
  }

  const accessToken = signAccessToken({
    userId: user._id.toString(),
    email:user.email,
  });

  const refreshToken = signRefreshToken({
    userId: user._id.toString(),
    email:user.email,
  })

  const userObject = user.toObject();
  const { password: _, __v, ...safeUser } = userObject;

  await RefreshToken.create({
    tokenHash: hashToken(refreshToken),
    userId: user._id,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    userAgent: "",
    ipAddress: "",
  });
  return {
    user: safeUser,
    accessToken,
    refreshToken,
  };
};

/**
 * Merge guest cart into user cart after login/register.
 * Controllers should call this with the guestId cookie (if any) after auth succeeds.
 */
export const mergeGuestCartOnLogin = async (
  guestId: string | undefined,
  userId: string
) => {
  if (!guestId) return;
  try {
    await mergeGuestCartIntoUser(guestId, userId);
  } catch (err) {
    console.error("mergeGuestCartIntoUser failed:", err);
  }
};

export const rotateRefreshToken = async (refreshToken: string):Promise<RotateResult> => {
  const hashed = hashToken(refreshToken);

  const existingToken = await RefreshToken.findOne({ tokenHash: hashed });

  if (!existingToken) {
    throw new Error("Invalid refresh token");
  }

  if (existingToken.revokedAt) {
    await RefreshToken.updateMany(
      { userId: existingToken.userId },
      { revokedAt: new Date() }
    );
    throw new Error("Suspicious activity detected. Please login again.");
  }


  if (existingToken.expiresAt < new Date()) {
    throw new Error("Token expired");
  }

  // verify token
  const payload = verifyRefreshToken(refreshToken);

  const user = await User.findById(payload.userId);
  if (!user) {
    throw new Error("User not found");
  }
  

  const newRefreshToken = signRefreshToken({
    userId: user._id.toString(),
    email: user.email,
  });

  existingToken.revokedAt = new Date();
  existingToken.replacedByTokenHash = hashToken(newRefreshToken);
  await existingToken.save();

  await RefreshToken.create({
    tokenHash: hashToken(newRefreshToken),
    userId: user._id,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });


  const newAccessToken = signAccessToken({
    userId: user._id.toString(),
    email: user.email,

  });
  const userObject = user.toObject();
  const { password: _, __v, ...safeUser } = userObject;

  return {
    user: safeUser,
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
};


export const handleGoogleUser = async (user: UserDocument) => {
  const wallet = await getOrCreateWallet(user._id.toString());

  const accessToken = signAccessToken({
    userId: user._id.toString(),
    email: user.email,
  });
  const refreshToken = signRefreshToken({
    userId: user._id.toString(),
    email: user.email,
  });

  await RefreshToken.create({
    tokenHash: hashToken(refreshToken),
    userId: user._id,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  return { user, wallet, accessToken, refreshToken };
};


export const logoutUser = async (refreshToken: string) => {
  const hashed = hashToken(refreshToken);

  const token = await RefreshToken.findOne({ tokenHash: hashed });

  if (!token) return;

  token.revokedAt = new Date();
  await token.save();
};

export const changePassword = async ({userId,currentPassword, newPassword}:changePasswordInput)=>{
  if(!currentPassword || !newPassword){
    throw new Error("Current and new passwords are required" );
  }

  const user = await User.findById(userId);
  if(!user){
    throw new Error("User not found");
  }

  if (!user.password) {
    throw new Error("User does not have a password set");
  }

  const isPasswordValid = await comparePassword(currentPassword, user.password);
  if(!isPasswordValid){
    throw new Error("Current password is incorrect");
  }

  if(newPassword.length <8 ){
    throw new Error("New password must be at least 8 characters long")
  }

      if (currentPassword === newPassword) {
      throw new Error("New password cannot be the same as the old password") 
    }

    const hashedNewPassword = await hashPassword(newPassword);
    user.password = hashedNewPassword;
    user.passwordChangedAt = new Date();
    await user.save();

    sendPasswordChangedEmail({ to: user.email, name: user.name }).catch((err) =>
      console.error("sendPasswordChangedEmail failed:", err)
    );

    await RefreshToken.updateMany(
      { userId: user._id },
      { revokedAt: new Date() }
    );

    return{message:"Password changed successfully"}
}

export const resetPasswordLink = async({to}:resetInput)=>{
// to is email address
try{
    const user = await User.findOne({email:to});
  if (!user) {
      return { message: "If this email exists, a reset link has been sent" };
  }
  const token = generateResetPasswordToken({userId:user._id.toString(),email:user.email});
  await resetPasswordEmail({to,token})
  return{message:"Reset email sent"}
}catch(err:any){
  throw new Error(err.message || "Could not send reset email")
}
}

export const resetPassword = async ({token, newPassword, confirmPassword}:ResetPasswordInput)=>{
  try{
    
    if(!token){
    throw new Error("Invalid or missing token");
  }

  if(usedResetTokens.has(token)){
    throw new Error("Token has already been used")
  }

  const payload = verifyPasswordResetToken(token) as Payload;
  if(!payload || !payload.email){
    throw new Error("Token expired or invalid")
  }
  const email = payload.email;
  if(!newPassword || !confirmPassword){
    throw new Error("New password and confirmPassword are required")
  }
  if(newPassword.length < 8){
    throw new Error("Password is below 8 characters")
  }
  const user = await User.findOne({email});
  if(!user){
    throw new Error("User does not exist")
  }
  if(!user.password){
    throw new Error("User does not have a password set")
  } 

  const isSame = await comparePassword(newPassword, user.password);
  if (isSame) {
    throw new Error("New password cannot be same as old password");
  }
  if(newPassword !== confirmPassword){
    throw new Error("New password and confirm password don't match")
  }

  const hashedPassword = await hashPassword(newPassword);
  user.password = hashedPassword;
  user.passwordChangedAt = new Date();
  await user.save();

  usedResetTokens.add(token);

  await RefreshToken.updateMany(
    { userId: user._id },
    { revokedAt: new Date() }
  );

  sendPasswordChangedEmail({ to: user.email, name: user.name }).catch((err) =>
    console.error("sendPasswordChangedEmail failed:", err)
  );

  return {message:"Password Reset Successfully"};

  }catch(err:any){
    throw new Error(err.message || "Password reset failed")
  }
}