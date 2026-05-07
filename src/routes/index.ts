import { Router } from "express";
import blogRoutes from "./blogRoutes";
import authRoutes from "./authRoutes";
import walletRoutes from "./walletRoutes";
import ordersRoutes from "./ordersRoutes";
import menuRoutes from "./menuRoutes";
import cartRoutes from "./cartRoutes";
import paymentRoutes from "./paymentRoutes";
import notificationRoutes from "./notificationRoutes";
const router = Router();
router.use("/menu", menuRoutes);
router.use("/notifications", notificationRoutes);

router.use("/auth", authRoutes);
router.use("/blogs", blogRoutes);

router.use("/wallet", walletRoutes);
router.use("/orders", ordersRoutes);
router.use("/cart", cartRoutes);
router.use("/payments", paymentRoutes);

export default router;