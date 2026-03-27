import Logger from "../../config/logger";
import {RequestHandler} from "express";
import * as Blog from "../models/blog.model";
import * as Users from "../models/user.model";
import * as validator from "../services/validator";
import schemas from "../resources/schemas.json";


export const getAllBlogReactions: RequestHandler = async (req, res) => {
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
        const reactions = await Blog.getAllReactionsForBlog(id);
        res.status(200).json(reactions);
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const reactToBlog: RequestHandler = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.status(400).send();
            return;
        }
        const validation = await validator.validate((schemas as any).blog_react, req.body);
        if (validation !== true) {
            res.status(400).send();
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
        if (blog.creatorId === user.id) {
            res.status(403).send();
            return;
        }
        await Blog.upsertReactionForBlog(id, user.id, req.body.reaction);
        res.status(200).send();
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const deleteReactionFromBlog: RequestHandler = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.status(400).send();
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
        const reaction = await Blog.getReactionForUserOnBlog(id, user.id);
        if (!reaction) {
            res.status(403).send();
            return;
        }
        await Blog.deleteReactionForBlog(id, user.id);
        res.status(200).send();
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const getAllBlogComments: RequestHandler = async (req, res) => {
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
        const comments = await Blog.getAllCommentsForBlog(id);
        res.status(200).json(comments);
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const addCommentToBlog: RequestHandler = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.status(400).send();
            return;
        }
        const validation = await validator.validate((schemas as any).blog_comment_post, req.body);
        if (validation !== true) {
            res.status(400).send();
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
        const comment = req.body.comment;
        const parentId = req.body.parentId !== undefined ? req.body.parentId : null;
        if (parentId !== null) {
            const parentComment = await Blog.getCommentById(parentId);
            if (!parentComment || parentComment.blogId !== id) {
                res.status(404).send();
                return;
            }
            if (parentComment.parentId !== null) {
                res.status(403).send();
                return;
            }
        }
        await Blog.addCommentForBlog(id, user.id, comment, parentId);
        res.status(201).send();
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};
