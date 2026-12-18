import { Router } from "express";
import { prisma } from "../lib/prisma.js";

const router = Router();

// GET /api/categories — List all categories with active product count
router.get("/", async (_req, res) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        _count: {
          select: {
            products: {
              where: {
                isActive: true,
                approvalStatus: "APPROVED",
              },
            },
          },
        },
      },
    });

    const formatted = categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      bannerUrl: cat.bannerUrl,
      model3dUrl: cat.model3dUrl,
      sortOrder: cat.sortOrder,
      productCount: cat._count.products,
    }));

    res.json({ categories: formatted });
  } catch (error) {
    console.error("Categories list error:", error);
    res.status(500).json({ message: "Failed to fetch categories" });
  }
});

// GET /api/categories/:slug — Single category metadata for /category/[slug]
router.get("/:slug", async (req, res) => {
  try {
    const { slug } = req.params;

    const category = await prisma.category.findUnique({
      where: { slug },
      include: {
        _count: {
          select: {
            products: {
              where: {
                isActive: true,
                approvalStatus: "APPROVED",
              },
            },
          },
        },
      },
    });

    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    res.json({
      category: {
        id: category.id,
        name: category.name,
        slug: category.slug,
        bannerUrl: category.bannerUrl,
        model3dUrl: category.model3dUrl,
        sortOrder: category.sortOrder,
        productCount: category._count.products,
      },
    });
  } catch (error) {
    console.error("Category detail error:", error);
    res.status(500).json({ message: "Failed to fetch category" });
  }
});

export default router;
