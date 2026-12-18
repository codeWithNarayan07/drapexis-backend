import { Router } from "express";
import { prisma } from "../lib/prisma.js";

const router = Router();

// GET /api/products?category=mens-fashion&search=hoodie&minPrice=500&maxPrice=3000&sort=price_asc
router.get("/", async (req, res) => {
  try {
    const {
      category,
      search,
      minPrice,
      maxPrice,
      sort = "newest",
      page = "1",
      limit = "12",
    } = req.query;

    const where: any = {
      isActive: true,
      approvalStatus: "APPROVED",
    };

    if (category && typeof category === "string") {
      where.category = { slug: category };
    }

    if (search && typeof search === "string") {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    if (minPrice || maxPrice) {
      where.sellingPrice = {};
      if (minPrice) where.sellingPrice.gte = Number(minPrice);
      if (maxPrice) where.sellingPrice.lte = Number(maxPrice);
    }

    let orderBy: any = { createdAt: "desc" };
    if (sort === "price_asc") orderBy = { sellingPrice: "asc" };
    else if (sort === "price_desc") orderBy = { sellingPrice: "desc" };
    else if (sort === "popularity") orderBy = { rating: "desc" };

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.min(50, Math.max(1, Number(limit)));
    const skip = (pageNum - 1) * limitNum;

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
        },
        orderBy,
        skip,
        take: limitNum,
      }),
      prisma.product.count({ where }),
    ]);

    res.json({
      products,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error("Products list error:", error);
    res.status(500).json({ message: "Failed to fetch products" });
  }
});

// GET /api/products/:slug (Product Detail + Similar Products)
router.get("/:slug", async (req, res) => {
  try {
    const { slug } = req.params;

    const product = await prisma.product.findUnique({
      where: { slug },
      include: {
        category: true,
        seller: {
          select: {
            id: true,
            businessName: true,
            contactPerson: true,
          },
        },
      },
    });

    if (!product || !product.isActive) {
      return res.status(404).json({ message: "Product not found" });
    }

    const similarProducts = await prisma.product.findMany({
      where: {
        categoryId: product.categoryId,
        id: { not: product.id },
        isActive: true,
        approvalStatus: "APPROVED",
      },
      take: 4,
    });

    res.json({ product, similarProducts });
  } catch (error) {
    console.error("Product detail error:", error);
    res.status(500).json({ message: "Failed to fetch product details" });
  }
});

export default router;

// GET /api/products?category=mens-fashion&search=hoodie&minPrice=500&maxPrice=3000&sort=price_asc&inStock=true&size=M&color=Black
router.get("/", async (req, res) => {
  try {
    const {
      category,
      search,
      minPrice,
      maxPrice,
      size,
      color,
      inStock,
      sort = "newest",
      page = "1",
      limit = "12",
    } = req.query;

    const where: any = {
      isActive: true,
      approvalStatus: "APPROVED",
    };

    if (category && typeof category === "string" && category.trim()) {
      where.category = { slug: category.trim() };
    }

    if (search && typeof search === "string" && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
      ];
    }

    const parsedMin =
      minPrice !== undefined && minPrice !== "" ? Number(minPrice) : NaN;
    const parsedMax =
      maxPrice !== undefined && maxPrice !== "" ? Number(maxPrice) : NaN;
    if (!Number.isNaN(parsedMin) || !Number.isNaN(parsedMax)) {
      where.sellingPrice = {};
      if (!Number.isNaN(parsedMin)) where.sellingPrice.gte = parsedMin;
      if (!Number.isNaN(parsedMax)) where.sellingPrice.lte = parsedMax;
    }

    if (size && typeof size === "string" && size.trim()) {
      where.sizes = { has: size.trim() };
    }

    if (color && typeof color === "string" && color.trim()) {
      where.colors = { has: color.trim() };
    }

    if (inStock === "true") {
      where.stock = { gt: 0 };
    }

    let orderBy: any = { createdAt: "desc" };
    if (sort === "price_asc") orderBy = { sellingPrice: "asc" };
    else if (sort === "price_desc") orderBy = { sellingPrice: "desc" };
    else if (sort === "popularity" || sort === "popular")
      orderBy = { rating: "desc" };

    const rawPage = Number(page);
    const rawLimit = Number(limit);
    const pageNum = Number.isNaN(rawPage) ? 1 : Math.max(1, rawPage);
    const limitNum = Number.isNaN(rawLimit)
      ? 12
      : Math.min(50, Math.max(1, rawLimit));
    const skip = (pageNum - 1) * limitNum;

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
        },
        orderBy,
        skip,
        take: limitNum,
      }),
      prisma.product.count({ where }),
    ]);

    res.json({
      products,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error("Products list error:", error);
    res.status(500).json({ message: "Failed to fetch products" });
  }
});
