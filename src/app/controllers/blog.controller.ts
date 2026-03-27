import {RequestHandler} from "express";
import Logger from "../../config/logger";
import * as Blog from "../models/blog.model";
import * as Users from "../models/user.model";
import * as validator from "../services/validator";
import schemas from "../resources/schemas.json";

export const getAllBlogs: RequestHandler = async (req, res) => {
    try {
        const validation = await validator.validate((schemas as any).blog_search, req.query);
        if (validation !== true) {
            res.status(400).send();
            return;
        }
        const token = req.header("X-Authorization");
        const interactedByMe = String(req.query.interactedByMe).toLowerCase() === "true";
        let authUser: any = null;
        if (interactedByMe) {
            if (!token) {
                res.status(401).send();
                return;
            }
            authUser = await Users.getUserByToken(token);
            if (!authUser) {
                res.status(401).send();
                return;
            }
        }
        const startIndex = req.query.startIndex !== undefined ? Number(req.query.startIndex) : 0;
        const count = req.query.count !== undefined ? Number(req.query.count) : undefined;
        const q = req.query.q !== undefined ? String(req.query.q) : undefined;
        const numReactions = req.query.numReactions !== undefined ? Number(req.query.numReactions) : undefined;
        const creatorId = req.query.creatorId !== undefined ? Number(req.query.creatorId) : undefined;
        const sortBy = req.query.sortBy !== undefined ? String(req.query.sortBy) : "CREATED_DESC";
        const parseIds = (raw: any): number[] | undefined => {
            if (raw === undefined) {
                return undefined;
            }
            if (Array.isArray(raw)) {
                return raw.map((item) => Number(item));
            }
            return [Number(raw)];
        };
        const categoryIds = parseIds(req.query.categoryIds);
        const cityIds = parseIds(req.query.cityIds);
        if (
            Number.isNaN(startIndex) ||
            (count !== undefined && Number.isNaN(count)) ||
            (numReactions !== undefined && Number.isNaN(numReactions)) ||
            (creatorId !== undefined && Number.isNaN(creatorId)) ||
            (categoryIds && categoryIds.some(Number.isNaN)) ||
            (cityIds && cityIds.some(Number.isNaN))
        ) {
            res.status(400).send();
            return;
        }
        if (startIndex < 0 || (count !== undefined && count < 0) || (numReactions !== undefined && numReactions < 0)) {
            res.status(400).send();
            return;
        }
        if (categoryIds) {
            const categoryRows = await Blog.getCategoriesByIds(categoryIds);
            if (categoryRows.length !== categoryIds.length) {
                res.status(400).send();
                return;
            }
        }
        if (cityIds) {
            for (const cityId of cityIds) {
                const city = await Blog.getCityById(cityId);
                if (!city) {
                    res.status(400).send();
                    return;
                }
            }
        }
        const whereParts: string[] = [];
        const whereParams: any[] = [];
        if (q !== undefined) {
            whereParts.push("(b.title LIKE ? OR b.description LIKE ?)");
            whereParams.push(`%${q}%`, `%${q}%`);
        }
        if (creatorId !== undefined) {
            whereParts.push("b.creator_id = ?");
            whereParams.push(creatorId);
        }
        if (cityIds && cityIds.length) {
            whereParts.push(`b.city_id IN (${cityIds.map(() => "?").join(",")})`);
            whereParams.push(...cityIds);
        }
        if (categoryIds && categoryIds.length) {
            whereParts.push(
                `b.id IN (
                    SELECT DISTINCT bc.blog_id
                    FROM blog_categories bc
                    WHERE bc.category_id IN (${categoryIds.map(() => "?").join(",")})
                )`
            );
            whereParams.push(...categoryIds);
        }
        if (interactedByMe && authUser) {
            whereParts.push(
                `(b.id IN (
                    SELECT blog_id FROM blog_reactions WHERE user_id = ?
                ) OR b.id IN (
                    SELECT blog_id FROM blog_comments WHERE user_id = ?
                ))`
            );
            whereParams.push(authUser.id, authUser.id);
        }
        const whereClause = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
        let havingClause = "";
        const havingParams: any[] = [];
        if (numReactions !== undefined) {
            havingClause = "HAVING COUNT(DISTINCT br.id) >= ?";
            havingParams.push(numReactions);
        }
        let orderClause = "ORDER BY b.creation_date DESC, b.id ASC";
        switch (sortBy) {
            case "ALPHABETICAL_ASC":
                orderClause = "ORDER BY b.title ASC, b.id ASC";
                break;
            case "ALPHABETICAL_DESC":
                orderClause = "ORDER BY b.title DESC, b.id ASC";
                break;
            case "REACTIONS_ASC":
                orderClause = "ORDER BY numReactions ASC, b.id ASC";
                break;
            case "REACTIONS_DESC":
                orderClause = "ORDER BY numReactions DESC, b.id ASC";
                break;
            case "CREATED_ASC":
                orderClause = "ORDER BY b.creation_date ASC, b.id ASC";
                break;
            case "CREATED_DESC":
                orderClause = "ORDER BY b.creation_date DESC, b.id ASC";
                break;
            default:
                res.status(400).send();
                return;
        }
        const limitClause =
            count !== undefined
                ? `LIMIT ${count} OFFSET ${startIndex}`
                : `LIMIT 18446744073709551615 OFFSET ${startIndex}`;
        const blogs = await Blog.searchBlogs(
            whereClause,
            whereParams,
            havingClause,
            havingParams,
            orderClause,
            limitClause
        );
        const totalCount = await Blog.countBlogs(
            whereClause,
            whereParams,
            havingClause,
            havingParams
        );
        const blogIds = blogs.map((blog: any) => blog.blogId);
        const categoriesMap = await Blog.getBlogCategoryIdsMap(blogIds);
        const finalBlogs = blogs.map((blog: any) => ({
            ...blog,
            numReactions: Number(blog.numReactions),
            categoryIds: categoriesMap[blog.blogId] || []
        }));
        res.status(200).json({
            blogs: finalBlogs,
            count: totalCount
        });
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const getBlog: RequestHandler = async (req, res) => {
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
        res.status(200).json(blog);
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const addBlog: RequestHandler = async (req, res) => {
    try {
        const validation = await validator.validate((schemas as any).blog_post, req.body);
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
        const {title, description, series = null, cityId, categoryIds} = req.body;
        const city = await Blog.getCityById(cityId);
        if (!city) {
            res.status(400).send();
            return;
        }
        const categoryRows = await Blog.getCategoriesByIds(categoryIds);
        if (categoryRows.length !== categoryIds.length) {
            res.status(400).send();
            return;
        }
        if (series !== null) {
            const used = await Blog.seriesUsedByOtherUser(series, user.id);
            if (used) {
                res.status(403).send();
                return;
            }
        }
        const blogId = await Blog.createBlog(title, description, series, cityId, user.id);
        await Blog.insertBlogCategories(blogId, categoryIds);
        res.status(201).json({blogId});
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const updateBlog: RequestHandler = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.status(400).send();
            return;
        }
        const validation = await validator.validate((schemas as any).blog_patch, req.body);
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
        const existingBlog = await Blog.getBlogById(id);
        if (!existingBlog) {
            res.status(404).send();
            return;
        }
        if (existingBlog.creatorId !== user.id) {
            res.status(403).send();
            return;
        }
        if (Object.keys(req.body).length === 0) {
            res.status(400).send();
            return;
        }
        const {title, description, cityId, categoryIds, series} = req.body;
        if (series !== undefined && existingBlog.series !== null && existingBlog.series !== undefined) {
            res.status(403).send();
            return;
        }
        if (cityId !== undefined) {
            const city = await Blog.getCityById(cityId);
            if (!city) {
                res.status(400).send();
                return;
            }
        }
        if (categoryIds !== undefined) {
            const categoryRows = await Blog.getCategoriesByIds(categoryIds);
            if (categoryRows.length !== categoryIds.length) {
                res.status(400).send();
                return;
            }
        }
        if (series !== undefined && series !== null) {
            const used = await Blog.seriesUsedByOtherUser(series, user.id, id);
            if (used) {
                res.status(403).send();
                return;
            }
        }
        const fields: Record<string, any> = {};
        if (title !== undefined) {
            fields.title = title;
        }
        if (description !== undefined) {
            fields.description = description;
        }
        if (cityId !== undefined) {
            fields.city_id = cityId;
        }
        if (series !== undefined && !existingBlog.series) {
            fields.series = series;
        }
        await Blog.updateBlogFields(id, fields);
        if (categoryIds !== undefined) {
            await Blog.replaceBlogCategories(id, categoryIds);
        }
        res.status(200).send();
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const deleteBlog: RequestHandler = async (req, res) => {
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
        const existingBlog = await Blog.getBlogById(id);
        if (!existingBlog) {
            res.status(404).send();
            return;
        }
        if (existingBlog.creatorId !== user.id) {
            res.status(403).send();
            return;
        }
        const commentCount = await Blog.countCommentsOnBlog(id);
        if (commentCount > 0) {
            res.status(403).send();
            return;
        }
        await Blog.deleteBlogById(id);
        res.status(200).send();
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const getCategories: RequestHandler = async (req, res): Promise<void> => {
    try {
        const categories = await Blog.getAllCategories();
        res.status(200).json(categories);
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const getCities: RequestHandler = async (req, res): Promise<void> => {
    try {
        const cities = await Blog.getAllCities();
        res.status(200).json(cities);
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};

export const getSeries: RequestHandler = async (req, res): Promise<void> => {
    try {
        const id = Number(req.params.id);
        if (Number.isNaN(id) || id < 0) {
            res.status(400).send();
            return;
        }
        const user = await Users.getUserById(id);
        if (!user) {
            res.status(404).send();
            return;
        }
        const series = await Blog.getSeriesForUser(id);
        res.status(200).json(series);
    } catch (error) {
        Logger.error(error);
        res.status(500).send();
    }
};
