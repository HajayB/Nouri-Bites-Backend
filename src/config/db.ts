import mongoose from "mongoose";

import {env} from "./env";

export const connectDB = async ():Promise<void> =>{
    try {
        await mongoose.connect(env.mongodbUri);
        console.log("MongoDB connected")
    } catch (error) {
        console.error("MongoDb connection failed ");
        console.error(error);
        process.exit(1);
    }
}