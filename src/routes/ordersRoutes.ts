import { Router } from "express";
import { authenticate } from "../middleware/authenticate";
import {
  cancelOrderController,
  getUserOrdersController,
  getOrderByIdController,
} from "../controllers/orderController";

const router = Router();

router.use(authenticate);

router.get("/", getUserOrdersController);
router.get("/:orderId", getOrderByIdController);
router.patch("/:orderId/cancel", cancelOrderController);

export default router;
