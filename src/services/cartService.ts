import { Cart } from "../models/cartModel";
import { Menu } from "../models/menuModel";
import type { CartOwner } from "../middleware/identifyCartOwner";

/**
 * Turn a CartOwner into the mongo query + extras used when creating cart rows.
 * Centralising this avoids drift between user/guest code paths.
 */
const ownerFilter = (owner: CartOwner) =>
  owner.type === "user"
    ? { userId: owner.userId }
    : { guestId: owner.guestId };

const ownerCreateFields = (owner: CartOwner) =>
  owner.type === "user"
    ? { userId: owner.userId, isGuest: false }
    : { guestId: owner.guestId, isGuest: true };

export const addToCart = async (
  owner: CartOwner,
  menuId: string,
  quantity: number
) => {
  // Look up the current menu price so we can snapshot it on insert.
  // Existing rows keep their original priceAtAdd; subsequent quantity
  // bumps don't reprice.
  const menu = await Menu.findById(menuId).select("price isAvailable");
  if (!menu) {
    throw new Error("Menu item not found");
  }
  if (menu.isAvailable === false) {
    throw new Error("Menu item is not available");
  }

  const filter = { ...ownerFilter(owner), menuId };
  const updated = await Cart.findOneAndUpdate(
    filter,
    {
      $inc: { quantity },
      $setOnInsert: {
        ...ownerCreateFields(owner),
        menuId,
        priceAtAdd: menu.price,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return updated.toObject({ versionKey: false });
};

export const updateCartItem = async (
  owner: CartOwner,
  menuId: string,
  quantity: number
) => {
  const cart = await Cart.findOneAndUpdate(
    { ...ownerFilter(owner), menuId },
    { quantity },
    { returnDocument: "after" }
  );
  if (!cart) {
    throw new Error("Cart item not found");
  }
  return cart.toObject({ versionKey: false });
};

export const removeFromCart = async (owner: CartOwner, menuId: string) => {
  const result = await Cart.deleteOne({ ...ownerFilter(owner), menuId });
  if (result.deletedCount === 0) {
    throw new Error("Cart item not found");
  }
  return true;
};

export const getCartItems = async (owner: CartOwner) => {
  const items = await Cart.find(ownerFilter(owner)).populate(
    "menuId",
    "name price coverImageUrl isAvailable"
  );
  return items.map((item) => item.toObject({ versionKey: false }));
};

export const clearCart = async (owner: CartOwner) => {
  await Cart.deleteMany(ownerFilter(owner));
  return true;
};

export const getCartItemCount = async (owner: CartOwner) => {
  // Returns total quantity across all cart rows (not the number of distinct rows).
  const result = await Cart.aggregate<{ total: number }>([
    { $match: ownerFilter(owner) },
    { $group: { _id: null, total: { $sum: "$quantity" } } },
  ]);
  return result[0]?.total ?? 0;
};

export const getCartTotalPrice = async (owner: CartOwner) => {
  const items = await Cart.find(ownerFilter(owner)).select(
    "quantity priceAtAdd"
  );
  return items.reduce(
    (total, item) => total + (item.priceAtAdd ?? 0) * item.quantity,
    0
  );
};

export const getCartItem = async (owner: CartOwner, menuId: string) => {
  const item = await Cart.findOne({ ...ownerFilter(owner), menuId }).populate(
    "menuId",
    "name price coverImageUrl"
  );
  if (!item) {
    throw new Error("Cart item not found");
  }
  return item.toObject({ versionKey: false });
};

export const isCartEmpty = async (owner: CartOwner) => {
  const count = await Cart.countDocuments(ownerFilter(owner));
  return count === 0;
};

export const getCartSummary = async (owner: CartOwner) => {
  const items = await Cart.find(ownerFilter(owner)).select(
    "quantity priceAtAdd"
  );
  const totalItems = items.reduce((s, i) => s + i.quantity, 0);
  const totalPrice = items.reduce(
    (total, item) => total + (item.priceAtAdd ?? 0) * item.quantity,
    0
  );
  return { totalItems, totalPrice };
};

/**
 * Merge a guest cart into a user's cart after login/register.
 *
 * Uses a single `bulkWrite` of upserts (one per guest item) plus a single
 * `deleteMany` to wipe the guest rows — turning what was 1 + 2N queries
 * into 2 queries total. `$inc` is atomic so concurrent merges can't drop
 * quantities, and `$setOnInsert` carries `priceAtAdd` only when this is
 * a brand-new line for the user.
 */
export const mergeGuestCartIntoUser = async (
  guestId: string,
  userId: string
) => {
  const guestItems = await Cart.find({ guestId }).select(
    "menuId quantity priceAtAdd"
  );
  if (guestItems.length === 0) return true;

  const ops = guestItems.map((g) => ({
    updateOne: {
      filter: { userId, menuId: g.menuId },
      update: {
        $inc: { quantity: g.quantity },
        $setOnInsert: {
          userId,
          menuId: g.menuId,
          isGuest: false,
          priceAtAdd: g.priceAtAdd,
        },
      },
      upsert: true,
    },
  }));

  // Mongoose coerces string ids → ObjectId at runtime; the bulkWrite types
  // are stricter than the runtime, hence the cast.
  await Cart.bulkWrite(ops as any, { ordered: false });
  await Cart.deleteMany({ guestId });

  return true;
};
