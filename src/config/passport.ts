import passport from "passport";
import {
  Strategy as GoogleStrategy,
  Profile,
  VerifyCallback,
} from "passport-google-oauth20";
import { env } from "./env";
import { User, UserDocument } from "../models/userModel";

// Express.User is augmented in src/types/express/index.d.ts to be
// `{ userId, email, role }`. Pass exactly that shape into `done` so the
// rest of the app can read req.user safely without casts.
const toAuthUser = (doc: UserDocument): Express.User => ({
  userId: doc._id.toString(),
  email: doc.email,
  role: "USER",
});

passport.use(
  new GoogleStrategy(
    {
      clientID: env.google.clientId!,
      clientSecret: env.google.clientSecret!,
      callbackURL: env.google.redirectUrl,
    },
    async (
      _accessToken: string,
      _refreshToken: string,
      profile: Profile,
      done: VerifyCallback
    ) => {
      try {
        const existingUser = await User.findOne({ googleId: profile.id });

        if (existingUser) {
          return done(null, toAuthUser(existingUser));
        }

        const emailAddress = profile.emails?.[0]?.value;

        if (!emailAddress) {
          return done(new Error("No email found in Google profile"));
        }

        // Link to an existing local account ONLY if the original email
        // ownership was already proven. Otherwise an attacker who knows
        // the email could hijack an unverified account by signing in
        // with Google.
        const userByEmail = await User.findOne({ email: emailAddress });

        if (userByEmail && userByEmail.isVerified) {
          userByEmail.googleId = profile.id;
          await userByEmail.save();
          return done(null, toAuthUser(userByEmail));
        }

        if (userByEmail && !userByEmail.isVerified) {
          // Don't silently link to an unverified local account.
          return done(
            new Error(
              "An unverified account already exists for this email. Please verify it first."
            )
          );
        }

        const newUser = await User.create({
          name: profile.displayName,
          email: emailAddress,
          googleId: profile.id,
          isVerified: true, // Google has already verified this email
        });

        return done(null, toAuthUser(newUser));
      } catch (error) {
        return done(error as Error);
      }
    }
  )
);

export default passport;
