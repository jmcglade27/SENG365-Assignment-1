import Logger from "../../config/logger";
import {RequestHandler} from "express";
import fs from "fs/promises";
import path from "path";
import * as Blog from "../models/blog.model";
import * as Users from "../models/user.model";


const IMAGE_DIR = path.join("storage", "images");

const contentTypeToExtension = (contentType?: string): string | null => {
    if (contentType === "image/png") {
        return "png";
    }
    if (contentType === "image/jpeg") {
        return "jpg";
    }
    if (contentType === "image/gif") {
        return "gif";
    }
    return null;
};

const extensionToContentType = (filename: string): string => {
    const lower = filename.toLowerCase();
    if (lower.endsWith(".png")) {
        return "image/png";
    }
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
        return "image/jpeg";
    }
    if (lower.endsWith(".gif")) {
        return "image/gif";
    }
    return "application/octet-stream";
};

export const getBlogImage: RequestHandler = async (req, res): Promise<void> => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.status(400).send();
            return;
        }
        const blog = await Blog.getBlogById(id);
        if (!blog) {
            res.status(404).send();
            return;
        }
        if (!blog.image_filename) {
            res.status(404).send();
            return;
        }
        const filePath = path.join(IMAGE_DIR, blog.image_filename);
        const imageBuffer = await fs.readFile(filePath);
        res.setHeader("Content-Type", extensionToContentType(blog.image_filename));
        res.status(200).send(imageBuffer);
    } catch (error) {
        Logger.error(error);
        res.status(404).send();
    }
};

export const setBlogImage: RequestHandler = async (req, res): Promise<void> => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.status(404).send();
            return;
        }
        const token = req.header("X-Authorization");
        if (!token) {
            res.status(401).send();
            return;
        }
        const user = await Users.getUserByToken(token);
        if (!user) {
            res.status(401).send();
            return;
        }
        const blog = await Blog.getBlogById(id);
        if (!blog) {
            res.status(404).send();
            return;
        }
        if (blog.creatorId !== user.id) {
            res.status(403).send();
            return;
        }
        const contentType = req.header("Content-Type");
        const extension = contentTypeToExtension(contentType);
        if (!extension || !req.body || !Buffer.isBuffer(req.body) || req.body.length === 0) {
            res.status(400).send();
            return;
        }
        const alreadyHadImage = !!blog.image_filename;
        const filename = `blog_${id}.${extension}`;
        const filePath = path.join(IMAGE_DIR, filename);
        await fs.writeFile(filePath, req.body);
        await Blog.updateBlogFields(id, {image_filename: filename});
        res.status(alreadyHadImage ? 200 : 201).send();
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};
