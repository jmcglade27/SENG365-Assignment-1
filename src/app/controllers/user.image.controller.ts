import {RequestHandler} from "express";
import Logger from "../../config/logger";
import fs from "fs/promises";
import path from "path";
import {getPool} from "../../config/db";
import * as Users from "../models/user.model";


const IMAGE_DIR = path.join("storage", "images");

const contentTypeToExtension = (contentType?: string): string | null => {
    if (contentType === "image/png") return "png";
    if (contentType === "image/jpeg") return "jpg";
    if (contentType === "image/gif") return "gif";
    return null;
};

const extensionToContentType = (filename: string): string => {
    const lower = filename.toLowerCase();
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
    if (lower.endsWith(".gif")) return "image/gif";
    return "application/octet-stream";
};

const getImage: RequestHandler = async (req, res): Promise<void> => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.status(400).send();
            return;
        }
        const user = await Users.getUserById(id);
        if (!user || !user.image_filename) {
            res.status(404).send();
            return;
        }
        const filePath = path.join(IMAGE_DIR, user.image_filename);
        const image = await fs.readFile(filePath);
        res.contentType(extensionToContentType(user.image_filename));
        res.status(200).send(image);
    } catch (error) {
        Logger.error(error);
        res.status(404).send();
    }
};

const setImage: RequestHandler = async (req, res): Promise<void> => {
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
        const authUser = await Users.getUserByToken(token);
        if (!authUser) {
            res.status(401).send();
            return;
        }
        const user = await Users.getUserById(id);
        if (!user) {
            res.status(404).send();
            return;
        }
        if (authUser.id !== id) {
            res.status(403).send();
            return;
        }
        const ext = contentTypeToExtension(req.header("Content-Type"));
        if (!ext || !req.body || !Buffer.isBuffer(req.body) || req.body.length === 0) {
            res.status(400).send();
            return;
        }
        const filename = `user_${id}.${ext}`;
        const filePath = path.join(IMAGE_DIR, filename);
        await fs.writeFile(filePath, req.body);
        const alreadyHadImage = !!user.image_filename;
        await getPool().query(
            "UPDATE user SET image_filename = ? WHERE id = ?",
            [filename, id]
        );
        res.status(alreadyHadImage ? 200 : 201).send();
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

const deleteImage: RequestHandler = async (req, res): Promise<void> => {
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
        const authUser = await Users.getUserByToken(token);
        if (!authUser) {
            res.status(401).send();
            return;
        }
        const user = await Users.getUserById(id);
        if (!user) {
            res.status(404).send();
            return;
        }
        if (authUser.id !== id) {
            res.status(403).send();
            return;
        }
        if (!user.image_filename) {
            res.status(404).send();
            return;
        }
        const filePath = path.join(IMAGE_DIR, user.image_filename);
        try {
            await fs.unlink(filePath);
        } catch (_err) {
        }
        await getPool().query(
            "UPDATE user SET image_filename = NULL WHERE id = ?",
            [id]
        );
        res.status(200).send();
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export {getImage, setImage, deleteImage};
