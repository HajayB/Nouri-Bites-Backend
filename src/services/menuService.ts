import {Menu, MenuDocument} from "../models/menuModel";

export const GetMenuItems = async (page=1, limit=5, search="") => {

    try {
        const skip = (page - 1) * limit;

        const now = new Date();

        const query: Record<string, any> = { createdAt: { $lte: now } };
        if (search) {
            query.name = { $regex: search, $options: "i" };
        }

        const [menuItems, total] = await Promise.all([
            Menu.find(query).select("-__v").sort({ createdAt: -1 }).skip(skip).limit(limit),
            Menu.countDocuments(query),
        ]);

        return {
            data: menuItems,
            meta: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            }
        };
    } catch (error) {
        throw new Error(`Error fetching menu items: ${error}`);
    }
};

export const getMenuItemById = async (id: string): Promise<MenuDocument | null> => {
    try {
        const menuItem = await Menu.findById(id).select("-__v");
        if(!menuItem){
            throw new Error("Menu item not found");
        }
        return menuItem;
    } catch (error) {
        throw new Error(`Error fetching menu item by ID: ${error}`);
    }
};

