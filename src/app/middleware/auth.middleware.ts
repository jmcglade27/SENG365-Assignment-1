import {Request, Response, NextFunction} from "express";
import {getPool} from "../../config/db";

export interface AuthenticatedRequest extends Request {
    authUserId?: number;
}

const getTokenFromHeader = (req: Request): string | undefined => {
    const token = req.header("X-Authorization");
    if (token === undefined || token === null || token === "") {
        return undefined;
    }
    return token;
};

const authenticate = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const token = getTokenFromHeader(req);
        if (!token) {
            res.statusMessage = "Unauthorized";
            res.status(401).send();
            return;
        }

        const [rows]: any[] = await getPool().query(
            "SELECT id FROM user WHERE auth_token = ?",
            [token]
        );

        if (!rows.length) {
            res.statusMessage = "Unauthorized";
            res.status(401).send();
            return;
        }

        req.authUserId = rows[0].id;
        next();
    } catch (err) {
        res.statusMessage = "Internal Server Error";
        res.status(500).send();
    }
};

const tryAuthenticate = async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const token = getTokenFromHeader(req);
        if (!token) {
            next();
            return;
        }

        const [rows]: any[] = await getPool().query(
            "SELECT id FROM user WHERE auth_token = ?",
            [token]
        );

        if (rows.length) {
            req.authUserId = rows[0].id;
        }

        next();
    } catch (_err) {
        next();
    }
};

export {authenticate, tryAuthenticate};