import { Request, Response } from "express";
import {
  addToCart,
  removeFromCart,
  updateCartItem,
  getCartItems,
  clearCart,
  getCartItemCount,
  getCartTotalPrice,
  getCartItem,
} from "../services/cartService";

const requireOwner = (req: Request, res: Response) => {
  if (!req.cartOwner) {
    res
      .status(500)
      .json({ success: false, message: "Cart owner not resolved" });
    return null;
  }
  return req.cartOwner;
};

export const addItemToCart = async (req: Request, res: Response) => {
  try {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const { menuId, quantity } = req.body;

    if (!menuId || !quantity || typeof quantity !== "number" || quantity < 1) {
      res.status(400).json({
        success: false,
        message: "Menu ID and valid quantity are required",
      });
      return;
    }

    const result = await addToCart(owner, menuId, quantity);
    res.status(200).json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const returnCartItems = async (req: Request, res: Response) => {
  try {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const result = await getCartItems(owner);
    res.status(200).json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateItemInCart = async (req: Request, res: Response) => {
  try {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const { menuId, quantity } = req.body;

    if (!menuId || !quantity || typeof quantity !== "number" || quantity < 1) {
      res.status(400).json({
        success: false,
        message: "Menu ID and valid quantity are required",
      });
      return;
    }

    const result = await updateCartItem(owner, menuId, quantity);
    res.status(200).json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const removeCartItem = async (req: Request, res: Response) => {
  try {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const { menuId } = req.body;

    if (!menuId) {
      res
        .status(400)
        .json({ success: false, message: "Menu ID is required" });
      return;
    }

    await removeFromCart(owner, menuId);
    res
      .status(200)
      .json({ success: true, message: "Item removed from cart" });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const emptyCart = async (req: Request, res: Response) => {
  try {
    const owner = requireOwner(req, res);
    if (!owner) return;

    await clearCart(owner);
    res.status(200).json({ success: true, message: "Cart cleared" });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getTotalCartItems = async (req: Request, res: Response) => {
  try {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const count = await getCartItemCount(owner);
    res.status(200).json({ success: true, data: { count } });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getTotalPrice = async (req: Request, res: Response) => {
  try {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const totalPrice = await getCartTotalPrice(owner);
    res.status(200).json({ success: true, data: { totalPrice } });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getCartItemDetails = async (req: Request, res: Response) => {
  try {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const { menuId } = req.params;

    if (!menuId || typeof menuId !== "string") {
      res
        .status(400)
        .json({ success: false, message: "Menu ID is required" });
      return;
    }

    const cartItem = await getCartItem(owner, menuId);
    res.status(200).json({ success: true, data: cartItem });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
