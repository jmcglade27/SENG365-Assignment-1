import crypto from "crypto";


const hash = async (password: string): Promise<string> => {
    const hashed = crypto
        .createHash("sha256")
        .update(password)
        .digest("hex");
    return Promise.resolve(hashed);
};

const compare = async (password: string, comp: string): Promise<boolean> => {
    const hashed = crypto
        .createHash("sha256")
        .update(password)
        .digest("hex");
    return Promise.resolve(hashed === comp);
};

export {hash, compare};