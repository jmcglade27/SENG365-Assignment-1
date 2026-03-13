import {getPool} from "../../config/db";


const createUser = async (
    email: string,
    firstName: string,
    lastName: string,
    passwordHash: string
): Promise<number> => {
    const [result]: any = await getPool().query(
        "INSERT INTO user (email, first_name, last_name, password) VALUES (?, ?, ?, ?)",
        [email, firstName, lastName, passwordHash]
    );
    return result.insertId;
};

const getUserByEmail = async (email: string): Promise<any | null> => {
    const [rows]: any[] = await getPool().query(
        "SELECT * FROM user WHERE email = ?",
        [email]
    );
    return rows.length ? rows[0] : null;
};

const getUserById = async (id: number): Promise<any | null> => {
    const [rows]: any[] = await getPool().query(
        "SELECT * FROM user WHERE id = ?",
        [id]
    );
    return rows.length ? rows[0] : null;
};

const getUserByToken = async (token: string): Promise<any | null> => {
    const [rows]: any[] = await getPool().query(
        "SELECT * FROM user WHERE auth_token = ?",
        [token]
    );
    return rows.length ? rows[0] : null;
};

const setAuthToken = async (userId: number, token: string): Promise<void> => {
    await getPool().query(
        "UPDATE user SET auth_token = ? WHERE id = ?",
        [token, userId]
    );
};

const clearAuthToken = async (userId: number): Promise<void> => {
    await getPool().query(
        "UPDATE user SET auth_token = NULL WHERE id = ?",
        [userId]
    );
};

const emailInUseByAnotherUser = async (email: string, userId: number): Promise<boolean> => {
    const [rows]: any[] = await getPool().query(
        "SELECT id FROM user WHERE email = ? AND id <> ?",
        [email, userId]
    );
    return rows.length > 0;
};

const updateUserFields = async (
    userId: number,
    fields: Record<string, any>
): Promise<void> => {
    const keys = Object.keys(fields);
    if (!keys.length) {
        return;
    }
    const setClause = keys.map((key) => `${key} = ?`).join(", ");
    const values = keys.map((key) => fields[key]);
    values.push(userId);
    await getPool().query(
        `UPDATE user SET ${setClause} WHERE id = ?`,
        values
    );
};

export {
    createUser,
    getUserByEmail,
    getUserById,
    getUserByToken,
    setAuthToken,
    clearAuthToken,
    emailInUseByAnotherUser,
    updateUserFields
};
