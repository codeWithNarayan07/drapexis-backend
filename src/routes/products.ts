import { Router } from "express";
import { prisma } from "../lib/prisma.js";

const router = Router();

function formatProduct<
  T extends { originalPrice: number; sellingPrice: number; stock: number },
>(p: T) {
  const discountPercent =
    p.originalPrice > p.sellingPrice && p.originalPrice > 0
      ? Math.round(((p.originalPrice - p.sellingPrice) / p.originalPrice) * 100)
      : 0;

  return {
    ...p,
    discountPercent,
    inStock: p.stock > 0,
  };
}

// GET /api/products/homepage (Featured, Trending, New Arrivals, Best-Selling, Special Offers)
router.get("/homepage", async (_req, res) => {
  try {
    const baseWhere = { isActive: true, approvalStatus: "APPROVED" as const };
    const includeCategory = {
      category: { select: { id: true, name: true, slug: true } },
    };

    const [allApproved, newArrivalsRaw, bestSellingRaw] = await Promise.all([
      prisma.product.findMany({
        where: baseWhere,
        include: includeCategory,
        orderBy: { rating: "desc" },
        take: 24,
      }),
      prisma.product.findMany({
        where: baseWhere,
        include: includeCategory,
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.product.findMany({
        where: baseWhere,
        include: includeCategory,
        orderBy: [{ rating: "desc" }, { stock: "asc" }],
        take: 8,
      }),
    ]);

    const formattedAll = allApproved.map(formatProduct);

    const featured = formattedAll.slice(0, 8);
    const trending = [...formattedAll]
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 8);
    const newArrivals = newArrivalsRaw.map(formatProduct);
    const bestSelling = bestSellingRaw.map(formatProduct);
    const specialOffers = [...formattedAll]
      .filter((p) => p.discountPercent > 0)
      .sort((a, b) => b.discountPercent - a.discountPercent)
      .slice(0, 8);

    res.json({
      featured,
      trending,
      newArrivals,
      bestSelling,
      specialOffers,
    });
  } catch (error) {
    console.error("Homepage products error:", error);
    res.status(500).json({ message: "Failed to fetch homepage sections" });
  }
});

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
    else if (sort === "popularity" || sort === "popular") {
      orderBy = { rating: "desc" };
    }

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
      products: products.map(formatProduct),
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

// GET /api/products/:slug (Product Detail + Related Products)
router.get("/:slug", async (req, res) => {
  try {
    const { slug } = req.params;

    const product = await prisma.product.findUnique({
      where: { slug },
      include: {
        category: { select: { id: true, name: true, slug: true } },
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

    let relatedProducts = await prisma.product.findMany({
      where: {
        categoryId: product.categoryId,
        id: { not: product.id },
        isActive: true,
        approvalStatus: "APPROVED",
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
      },
      take: 4,
    });

    if (relatedProducts.length < 4) {
      const existingIds = [product.id, ...relatedProducts.map((p) => p.id)];
      const fallback = await prisma.product.findMany({
        where: {
          id: { notIn: existingIds },
          isActive: true,
          approvalStatus: "APPROVED",
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { rating: "desc" },
        take: 4 - relatedProducts.length,
      });
      relatedProducts = [...relatedProducts, ...fallback];
    }

    const formattedRelated = relatedProducts.map(formatProduct);

    res.json({
      product: formatProduct(product),
      relatedProducts: formattedRelated,
      similarProducts: formattedRelated,
    });
  } catch (error) {
    console.error("Product detail error:", error);
    res.status(500).json({ message: "Failed to fetch product details" });
  }
});

export default router;
