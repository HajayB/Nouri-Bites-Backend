import mongoose, {Document, Types} from 'mongoose';

export interface IBlog extends Document {
    title: string;
    description: string;
    content: string;
    cover_image?: string;
    state: string;
    read_count: number;
    reading_time: string;
    likes?: Types.ObjectId[]; // Array of user IDs who liked the blog
}

const blogSchema = new mongoose.Schema<IBlog>({
    title: {type: String, required: true},
    description: {type: String, required: true},
    content: {type: String, required: true},
    cover_image: {type: String},
    state: {type: String, enum: ['draft', 'published'], default: 'draft'},
    read_count: {type: Number, default: 0},
    reading_time: {type: String, default: "0 minutes"},
    likes: {type: [Types.ObjectId], ref: "User", default: []}
}, {
    timestamps: true
});

const Blog = mongoose.model<IBlog>('Blog', blogSchema);

export default Blog;