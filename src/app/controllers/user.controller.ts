import {RequestHandler} from "express";
import Logger from "../../config/logger";
import * as validator from "../services/validator";
import schemas from "../resources/schemas.json";
import * as passwords from "../services/passwords";
import randtoken from "rand-token";
import * as Users from "../models/user.model";


const register: RequestHandler = async (req, res): Promise<void> => {
    try {
        const validation = await validator.validate((schemas as any).user_register, req.body);
        if (validation !== true) {
            res.statusMessage = "Bad Request";
            res.status(400).send();
            return;
        }
        const {firstName, lastName, email, password} = req.body;
        const existingUser = await Users.getUserByEmail(email);
        if (existingUser) {
            res.statusMessage = "Forbidden";
            res.status(403).send();
            return;
        }
        const passwordHash = await passwords.hash(password);
        const userId = await Users.createUser(email, firstName, lastName, passwordHash);
        res.statusMessage = "Created";
        res.status(201).json({userId});
    } catch (error) {
        Logger.error(error);
        res.statusMessage = "Internal Server Error";
        res.status(500).send();
    }
};

const login: RequestHandler = async (req, res): Promise<void> => {
    try {
        const validation = await validator.validate((schemas as any).user_login, req.body);
        if (validation !== true) {
            res.statusMessage = "Bad Request";
            res.status(400).send();
            return;
        }
        const {email, password} = req.body;
        const user = await Users.getUserByEmail(email);
        if (!user) {
            res.statusMessage = "Unauthorized";
            res.status(401).send();
            return;
        }
        const matches = await passwords.compare(password, user.password);
        if (!matches) {
            res.statusMessage = "Unauthorized";
            res.status(401).send();
            return;
        }
        const token = randtoken.uid(32);
        await Users.setAuthToken(user.id, token);
        res.statusMessage = "OK";
        res.status(200).json({
            userId: user.id,
            token
        });
    } catch (error) {
        Logger.error(error);
        res.statusMessage = "Internal Server Error";
        res.status(500).send();
    }
};

const logout: RequestHandler = async (req, res): Promise<void> => {
    try {
        const token = req.header("X-Authorization");
        if (!token) {
            res.statusMessage = "Unauthorized";
            res.status(401).send();
            return;
        }
        const user = await Users.getUserByToken(token);
        if (!user) {
            res.statusMessage = "Unauthorized";
            res.status(401).send();
            return;
        }
        await Users.clearAuthToken(user.id);
        res.statusMessage = "OK";
        res.status(200).send();
    } catch (error) {
        Logger.error(error);
        res.statusMessage = "Internal Server Error";
        res.status(500).send();
    }
};

const view: RequestHandler = async (req, res): Promise<void> => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.statusMessage = "Bad Request";
            res.status(400).send();
            return;
        }
        const user = await Users.getUserById(id);
        if (!user) {
            res.statusMessage = "Not Found";
            res.status(404).send();
            return;
        }
        const token = req.header("X-Authorization");
        let tokenUser = null;
        if (token) {
            tokenUser = await Users.getUserByToken(token);
        }
        if (tokenUser && tokenUser.id === user.id) {
            res.statusMessage = "OK";
            res.status(200).json({
                firstName: user.first_name,
                lastName: user.last_name,
                email: user.email
            });
            return;
        }
        res.statusMessage = "OK";
        res.status(200).json({
            firstName: user.first_name,
            lastName: user.last_name
        });
    } catch (error) {
        Logger.error(error);
        res.statusMessage = "Internal Server Error";
        res.status(500).send();
    }
};

const update: RequestHandler = async (req, res): Promise<void> => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.statusMessage = "Bad Request";
            res.status(400).send();
            return;
        }
        const validation = await validator.validate((schemas as any).user_edit, req.body);
        if (validation !== true) {
            res.statusMessage = "Bad Request";
            res.status(400).send();
            return;
        }
        const token = req.header("X-Authorization");
        if (!token) {
            res.statusMessage = "Unauthorized";
            res.status(401).send();
            return;
        }
        const authUser = await Users.getUserByToken(token);
        if (!authUser) {
            res.statusMessage = "Unauthorized";
            res.status(401).send();
            return;
        }
        const targetUser = await Users.getUserById(id);
        if (!targetUser) {
            res.statusMessage = "Not Found";
            res.status(404).send();
            return;
        }
        if (authUser.id !== id) {
            res.statusMessage = "Forbidden";
            res.status(403).send();
            return;
        }
        const {
            firstName,
            lastName,
            email,
            password,
            currentPassword
        } = req.body;
        const bodyKeys = Object.keys(req.body);
        if (bodyKeys.length === 0) {
            res.statusMessage = "Bad Request";
            res.status(400).send();
            return;
        }
        const changingPassword =
            password !== undefined || currentPassword !== undefined;
        if (changingPassword) {
            if (password === undefined || currentPassword === undefined) {
                res.statusMessage = "Bad Request";
                res.status(400).send();
                return;
            }
            if (password === currentPassword) {
                res.statusMessage = "Forbidden";
                res.status(403).send();
                return;
            }
            const correct = await passwords.compare(currentPassword, targetUser.password);
            if (!correct) {
                res.statusMessage = "Unauthorized";
                res.status(401).send();
                return;
            }
        }
        if (email !== undefined) {
            const emailTaken = await Users.emailInUseByAnotherUser(email, id);
            if (emailTaken) {
                res.statusMessage = "Forbidden";
                res.status(403).send();
                return;
            }
        }
        const fields: Record<string, any> = {};
        if (firstName !== undefined) {
            fields.first_name = firstName;
        }
        if (lastName !== undefined) {
            fields.last_name = lastName;
        }
        if (email !== undefined) {
            fields.email = email;
        }
        if (password !== undefined) {
            fields.password = await passwords.hash(password);
        }
        await Users.updateUserFields(id, fields);
        res.statusMessage = "OK";
        res.status(200).send();
    } catch (error) {
        Logger.error(error);
        res.statusMessage = "Internal Server Error";
        res.status(500).send();
    }
};

export {register, login, logout, view, update};
