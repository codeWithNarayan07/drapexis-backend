import { Router } from "express";
import { prisma } from "../lib/prisma.js";

const router = Router();

// GET /api/homepage
router.get("/", async (_req, res) => {
  try {
    const activeFilter = {
      isActive: true,
      approvalStatus: "APPROVED" as const,
    };

    const [
      banners,
      categories,
      featured,
      trending,
      newArrivals,
      bestSellers,
      specialOffers,
    ] = await Promise.all([
      prisma.banner.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.product.findMany({
        where: { ...activeFilter, isFeatured: true },
        include: { category: true },
        take: 8,
      }),
      prisma.product.findMany({
        where: { ...activeFilter, isTrending: true },
        include: { category: true },
        take: 8,
      }),
      prisma.product.findMany({
        where: { ...activeFilter, isNewArrival: true },
        include: { category: true },
        take: 8,
      }),
      prisma.product.findMany({
        where: { ...activeFilter, isBestSeller: true },
        include: { category: true },
        take: 8,
      }),
      prisma.product.findMany({
        where: { ...activeFilter, discountPercent: { gte: 30 } },
        include: { category: true },
        orderBy: { discountPercent: "desc" },
        take: 8,
      }),
    ]);

    res.json({
      heroBanners: banners.filter((b) => b.type === "HERO"),
      promoBanners: banners.filter((b) => b.type === "PROMO"),
      categories,
      featured,
      trending,
      newArrivals,
      bestSellers,
      specialOffers,
    });
  } catch (error) {
    console.error("Homepage API error:", error);
    res.status(500).json({ message: "Failed to load homepage data" });
  }
});

export default router;
