import { Request, Response } from "express";
import {getBlogs, getBlogById, incrementReadCount, likeBlog} from "../services/blogService";

export const getBlogsController = async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const search = req.query.search as string || "";
        const result = await getBlogs(page, limit, search);
        res.status(200).json({message: "Blogs fetched successfully", ...result});
    } catch (error) {
        res.status(500).json({message: "Error fetching blogs", error});
    }
};

export const getBlogByIdController = async (req: Request, res: Response) => {
    try {
        const blog = await getBlogById(req.params.id.toString());
        if (!blog) {
            return res.status(404).json({message: "Blog not found"});
        }
        await incrementReadCount(req.params.id.toString());
        res.status(200).json(blog);
    } catch (error) {
        res.status(500).json({message: "Error fetching blog", error});
    }
};

export const likeBlogController = async (req: Request, res: Response) => {
    try {
        const blog = await likeBlog(req.params.id.toString(), req.user!.userId);
        res.status(200).json({message: "Liked", blog});
    } catch (error) {
        res.status(500).json({message: "Error liking blog", error});
    }
}; 