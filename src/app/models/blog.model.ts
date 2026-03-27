import {getPool} from "../../config/db";


const getAllCategories = async (): Promise<any[]> => {
    const [rows]: any[] = await getPool().query(
        "SELECT id AS categoryId, name FROM category ORDER BY id ASC"
    );
    return rows;
};

const getAllCities = async (): Promise<any[]> => {
    const [rows]: any[] = await getPool().query(
        "SELECT id AS cityId, name FROM city ORDER BY id ASC"
    );
    return rows;
};

const getCityById = async (id: number): Promise<any | null> => {
    const [rows]: any[] = await getPool().query(
        "SELECT * FROM city WHERE id = ?",
        [id]
    );
    return rows.length ? rows[0] : null;
};

const getCategoriesByIds = async (ids: number[]): Promise<any[]> => {
    if (!ids.length) {
        return [];
    }
    const [rows]: any[] = await getPool().query(
        `SELECT * FROM category WHERE id IN (${ids.map(() => "?").join(",")})`,
        ids
    );
    return rows;
};

const getBlogById = async (id: number): Promise<any | null> => {
    const [rows]: any[] = await getPool().query(
        `SELECT
            b.id AS blogId,
            b.title,
            b.description,
            b.creation_date AS creationDate,
            b.series,
            b.image_filename,
            b.creator_id AS creatorId,
            u.first_name AS creatorFirstName,
            u.last_name AS creatorLastName,
            b.city_id AS cityId,
            (
                SELECT COUNT(*) FROM blog_reactions br WHERE br.blog_id = b.id
            ) AS numReactions,
            (
                SELECT COUNT(DISTINCT bc.user_id) FROM blog_comments bc WHERE bc.blog_id = b.id
            ) AS numberOfUniqueCommenters
         FROM blog b
         JOIN user u ON b.creator_id = u.id
         WHERE b.id = ?`,
        [id]
    );
    if (!rows.length) {
        return null;
    }
    const blog = rows[0];
    const [categoryRows]: any[] = await getPool().query(
        "SELECT category_id FROM blog_categories WHERE blog_id = ? ORDER BY category_id ASC",
        [id]
    );
    blog.categoryIds = categoryRows.map((r: any) => r.category_id);
    return blog;
};

const getBlogCreatorId = async (id: number): Promise<number | null> => {
    const [rows]: any[] = await getPool().query(
        "SELECT creator_id FROM blog WHERE id = ?",
        [id]
    );
    return rows.length ? rows[0].creator_id : null;
};

const createBlog = async (
    title: string,
    description: string,
    series: string | null,
    cityId: number,
    creatorId: number
): Promise<number> => {
    const [result]: any = await getPool().query(
        `INSERT INTO blog (title, description, creation_date, series, creator_id, city_id)
         VALUES (?, ?, NOW(), ?, ?, ?)`,
        [title, description, series, creatorId, cityId]
    );
    return result.insertId;
};

const insertBlogCategories = async (blogId: number, categoryIds: number[]): Promise<void> => {
    if (!categoryIds.length) {
        return;
    }
    const values = categoryIds.map((categoryId) => [blogId, categoryId]);
    await getPool().query(
        "INSERT INTO blog_categories (blog_id, category_id) VALUES ?",
        [values]
    );
};

const replaceBlogCategories = async (blogId: number, categoryIds: number[]): Promise<void> => {
    await getPool().query("DELETE FROM blog_categories WHERE blog_id = ?", [blogId]);
    await insertBlogCategories(blogId, categoryIds);
};

const updateBlogFields = async (blogId: number, fields: Record<string, any>): Promise<void> => {
    const keys = Object.keys(fields);
    if (!keys.length) {
        return;
    }
    const setClause = keys.map((key) => `${key} = ?`).join(", ");
    const values = keys.map((key) => fields[key]);
    values.push(blogId);
    await getPool().query(
        `UPDATE blog SET ${setClause} WHERE id = ?`,
        values
    );
};

const deleteBlogById = async (blogId: number): Promise<void> => {
    await getPool().query("DELETE FROM blog WHERE id = ?", [blogId]);
};

const countCommentsOnBlog = async (blogId: number): Promise<number> => {
    const [rows]: any[] = await getPool().query(
        "SELECT COUNT(*) AS count FROM blog_comments WHERE blog_id = ?",
        [blogId]
    );
    return rows[0].count;
};

const getSeriesForUser = async (userId: number): Promise<string[]> => {
    const [rows]: any[] = await getPool().query(
        `SELECT DISTINCT series
         FROM blog
         WHERE creator_id = ? AND series IS NOT NULL
         ORDER BY series ASC`,
        [userId]
    );
    return rows.map((r: any) => r.series);
};

const seriesUsedByOtherUser = async (
    series: string,
    creatorId: number,
    blogId?: number
): Promise<boolean> => {
    let sql =
        `SELECT id FROM blog
         WHERE LOWER(series) = LOWER(?) AND creator_id <> ?`;
    const params: any[] = [series, creatorId];
    if (blogId !== undefined) {
        sql += " AND id <> ?";
        params.push(blogId);
    }
    const [rows]: any[] = await getPool().query(sql, params);
    return rows.length > 0;
};

const getBlogCategoryIdsMap = async (blogIds: number[]): Promise<Record<number, number[]>> => {
    if (!blogIds.length) {
        return {};
    }
    const [rows]: any[] = await getPool().query(
        `SELECT blog_id, category_id
         FROM blog_categories
         WHERE blog_id IN (${blogIds.map(() => "?").join(",")})
         ORDER BY category_id ASC`,
        blogIds
    );
    const result: Record<number, number[]> = {};
    for (const row of rows) {
        if (!result[row.blog_id]) {
            result[row.blog_id] = [];
        }
        result[row.blog_id].push(row.category_id);
    }
    return result;
};

const searchBlogs = async (
    whereClause: string,
    whereParams: any[],
    havingClause: string,
    havingParams: any[],
    orderClause: string,
    limitClause: string
): Promise<any[]> => {
    const [rows]: any[] = await getPool().query(
        `SELECT
            b.id AS blogId,
            b.title,
            b.city_id AS cityId,
            b.creator_id AS creatorId,
            u.first_name AS creatorFirstName,
            u.last_name AS creatorLastName,
            b.series,
            b.creation_date AS creationDate,
            COUNT(DISTINCT br.id) AS numReactions
         FROM blog b
         JOIN user u ON b.creator_id = u.id
         LEFT JOIN blog_reactions br ON b.id = br.blog_id
         ${whereClause}
         GROUP BY b.id
         ${havingClause}
         ${orderClause}
         ${limitClause}`,
        [...whereParams, ...havingParams]
    );
    return rows;
};

const countBlogs = async (
    whereClause: string,
    whereParams: any[],
    havingClause: string,
    havingParams: any[]
): Promise<number> => {
    const [rows]: any[] = await getPool().query(
        `SELECT COUNT(*) AS count
         FROM (
             SELECT b.id
             FROM blog b
             JOIN user u ON b.creator_id = u.id
             LEFT JOIN blog_reactions br ON b.id = br.blog_id
             ${whereClause}
             GROUP BY b.id
             ${havingClause}
         ) AS filtered`,
        [...whereParams, ...havingParams]
    );
    return rows[0].count;
};

const getAllReactionsForBlog = async (blogId: number): Promise<any[]> => {
    const [rows]: any[] = await getPool().query(
        `SELECT user_id AS userId, reaction
         FROM blog_reactions
         WHERE blog_id = ?
         ORDER BY id ASC`,
        [blogId]
    );
    return rows;
};

const getReactionForUserOnBlog = async (blogId: number, userId: number): Promise<any | null> => {
    const [rows]: any[] = await getPool().query(
        `SELECT id, reaction
         FROM blog_reactions
         WHERE blog_id = ? AND user_id = ?`,
        [blogId, userId]
    );
    return rows.length ? rows[0] : null;
};

const upsertReactionForBlog = async (blogId: number, userId: number, reaction: string): Promise<void> => {
    const existing = await getReactionForUserOnBlog(blogId, userId);
    if (existing) {
        await getPool().query(
            `UPDATE blog_reactions
             SET reaction = ?
             WHERE blog_id = ? AND user_id = ?`,
            [reaction, blogId, userId]
        );
    } else {
        await getPool().query(
            `INSERT INTO blog_reactions (blog_id, user_id, reaction)
             VALUES (?, ?, ?)`,
            [blogId, userId, reaction]
        );
    }
};

const deleteReactionForBlog = async (blogId: number, userId: number): Promise<void> => {
    await getPool().query(
        `DELETE FROM blog_reactions
         WHERE blog_id = ? AND user_id = ?`,
        [blogId, userId]
    );
};

const getAllCommentsForBlog = async (blogId: number): Promise<any[]> => {
    const [rows]: any[] = await getPool().query(
        `SELECT
            bc.id AS commentId,
            bc.user_id AS commenterId,
            bc.comment,
            u.first_name AS commenterFirstName,
            u.last_name AS commenterLastName,
            bc.timestamp,
            bc.parent_id AS parentId
         FROM blog_comments bc
         JOIN user u ON bc.user_id = u.id
         WHERE bc.blog_id = ?
         ORDER BY bc.timestamp DESC, bc.id DESC`,
        [blogId]
    );
    return rows;
};

const getCommentById = async (commentId: number): Promise<any | null> => {
    const [rows]: any[] = await getPool().query(
        `SELECT id, blog_id AS blogId, user_id AS userId, parent_id AS parentId, comment, timestamp
         FROM blog_comments
         WHERE id = ?`,
        [commentId]
    );
    return rows.length ? rows[0] : null;
};

const addCommentForBlog = async (
    blogId: number,
    userId: number,
    comment: string,
    parentId: number | null
): Promise<void> => {
    await getPool().query(
        `INSERT INTO blog_comments (blog_id, user_id, parent_id, comment)
         VALUES (?, ?, ?, ?)`,
        [blogId, userId, parentId, comment]
    );
};

export {
    getAllCategories,
    getAllCities,
    getCityById,
    getCategoriesByIds,
    getBlogById,
    getBlogCreatorId,
    createBlog,
    insertBlogCategories,
    replaceBlogCategories,
    updateBlogFields,
    deleteBlogById,
    countCommentsOnBlog,
    getSeriesForUser,
    seriesUsedByOtherUser,
    getBlogCategoryIdsMap,
    searchBlogs,
    countBlogs,
    getAllReactionsForBlog,
    getReactionForUserOnBlog,
    upsertReactionForBlog,
    deleteReactionForBlog,
    getAllCommentsForBlog,
    getCommentById,
    addCommentForBlog
};
