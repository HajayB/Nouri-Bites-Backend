import {sendContactMessage} from "../controllers/notificationController";
import { Router } from "express";

const router = Router();

router.post("/contact", sendContactMessage);

export default router;  