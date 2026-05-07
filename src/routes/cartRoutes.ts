import { Router } from "express";
import { identifyCartOwner } from "../middleware/identifyCartOwner";
import {
  addItemToCart,
  returnCartItems,
  updateItemInCart,
  removeCartItem,
  emptyCart,
  getTotalCartItems,
  getTotalPrice,
  getCartItemDetails,
} from "../controllers/cartController";

const router = Router();

// Works for both logged-in users and guests (guest cookie auto-issued).
router.use(identifyCartOwner);

router.get("/", returnCartItems);
router.post("/add", addItemToCart);
router.patch("/update", updateItemInCart);
router.delete("/remove", removeCartItem);
router.delete("/empty", emptyCart);
router.get("/total-items", getTotalCartItems);
router.get("/total-price", getTotalPrice);
router.get("/item-details/:menuId", getCartItemDetails);

export default router;
