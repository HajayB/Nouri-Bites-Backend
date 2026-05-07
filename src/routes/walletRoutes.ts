import { Router } from "express";
import { authenticate } from "../middleware/authenticate";
import {
  getBalance,
  getTransactions,
  fundWallet,
  verifyFunding,
} from "../controllers/walletController";

const router = Router();

// All wallet routes require authentication
router.use(authenticate);

router.get("/balance", getBalance);
router.get("/transactions", getTransactions);
router.post("/fund", fundWallet);
router.get("/fund/verify", verifyFunding);

export default router;
