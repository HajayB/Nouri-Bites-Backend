import {Request, Response} from "express";

import {GetMenuItems, getMenuItemById} from "../services/menuService";

export const returnMenuItems = async (req: Request, res: Response) => {
    try {
        const page = Math.max(parseInt(req.query.page as string) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 12, 1), 100);
        const search = ((req.query.search as string) || "").trim();

        const menuItems = await GetMenuItems(page, limit, search);
        res.status(200).json({success: true, data: menuItems});
    } catch (err: any) {
        res.status(500).json({success: false, message: err.message});
    }
};

export const returnMenuItemById = async (req: Request, res: Response) => {
    try {
        const {id} = req.params;
        const menuItem = await getMenuItemById(id.toString());
        if (!menuItem) {
            res.status(404).json({success: false, message: "Menu item not found"});
            return;
        }
        res.status(200).json({success: true, data: menuItem});
    } catch (err: any) {
        res.status(500).json({success: false, message: err.message});
    }
};