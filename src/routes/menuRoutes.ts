import { Router } from "express";

import { returnMenuItems, returnMenuItemById } from "../controllers/menuController";

const router = Router();

router.get("/", returnMenuItems);
router.get("/:id", returnMenuItemById);

export default router;