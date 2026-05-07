import Blog  from "../models/blogModel";
import { Types } from "mongoose";

export const getBlogs = async (page: number = 1, limit: number = 10, search: string = "") => {
    const skip = (page - 1) * limit;
    const [blogs, total] = await Promise.all([
        Blog.find({
            $or: [
                { title: { $regex: search, $options: "i" } },
                { description: { $regex: search, $options: "i" } },
                { content: { $regex: search, $options: "i" } }
            ]
        }).sort({createdAt: -1}).skip(skip).limit(limit).select("-__v"),
        Blog.countDocuments({
            $or: [
                { title: { $regex: search, $options: "i" } },
                { description: { $regex: search, $options: "i" } },
                { content: { $regex: search, $options: "i" } }
            ]
        })
    ]);
    return {
        data: blogs,
        meta: {
            total, 
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            likes: blogs.map(blog => blog.likes ? blog.likes.length : 0)
        }, 
    };
};

export const getBlogById = async (id: string) => {
    return await Blog.findById(id).select("-__v");
};

export const incrementReadCount = async (id: string) => {
    return await Blog.findByIdAndUpdate(id, {$inc: {read_count: 1}}, {new: true}).select("-__v");
};

export const likeBlog = async (id: string, userId: string) => {
    const blog = await Blog.findById(id);
    if (!blog) {
        throw new Error("Blog not found");
    }
    if (!blog.likes) {
        blog.likes = [];
    }

    const userObjectId = new Types.ObjectId(userId);
    const alreadyLiked = blog.likes.some(likeId => likeId.toString() === userId);

    if (alreadyLiked) {
        // User already liked, so unlike
        blog.likes = blog.likes.filter(likeId => likeId.toString() !== userId);
    } else {
        // Like the blog
        blog.likes.push(userObjectId);
    }
    const updatedBlog = await blog.save();

    return updatedBlog.toObject({ versionKey: false });
};

