import {getBlogsController, getBlogByIdController, likeBlogController} from "../controllers/blogController";
import {Router} from "express";
import {authenticate} from "../middleware/authenticate";
const router = Router();

router.get("/", getBlogsController);
router.get("/:id", authenticate, getBlogByIdController);
router.post("/:id/like", authenticate, likeBlogController);

export default router;  