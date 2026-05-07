import express from "express";
import cookieParser from "cookie-parser";
import passport from "passport";
import { env } from "./config/env";
import routes from "./routes";
import cors from "cors";
import { Request, Response } from "express";

const app = express();

//Raw body ONLY for Paystack webhook
app.use(
  "/api/payments/webhook",
  express.raw({ type: "application/json" })
);

// Middleware
app.use(express.json({limit: "300kb"}));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(passport.initialize());
app.use(cors({
  origin: env.frontendUrl,
  credentials: true,
}));

// Mount all routes under /api
app.use("/api", routes);

// Health check
app.get("/health", (_req, res: Response) => {
  res.json({ status: "ok" });
});

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({ message: "Server is live " });
});

app.use((req, res) => {
  res.status(404).json({ message: "Endpoint not found" });
});

export default app;
