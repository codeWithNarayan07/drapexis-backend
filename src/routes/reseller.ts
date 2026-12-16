import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  authorizeRoles,
  AuthRequest,
} from "../middleware/auth.js";

const router = Router();
router.use(authenticate, authorizeRoles("RESELLER"));

// GET /api/reseller/links
router.get("/links", async (req: AuthRequest, res) => {
  try {
    const links = await prisma.resellerLink.findMany({
      where: { resellerId: req.user!.userId },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            sellingPrice: true,
            images: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ links });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch reseller links" });
  }
});

// POST /api/reseller/links
router.post("/links", async (req: AuthRequest, res) => {
  try {
    const { productId, estimatedMargin = 100 } = req.body;
    if (!productId) {
      return res.status(400).json({ message: "productId is required" });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId as string },
    });
    if (!product || !product.isActive) {
      return res.status(404).json({ message: "Product not found" });
    }

    const margin = Number(estimatedMargin);
    const resellerPrice = product.sellingPrice + margin;
    const shareCode = `DRP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const link = await prisma.resellerLink.create({
      data: {
        resellerId: req.user!.userId,
        productId: product.id,
        shareCode,
        resellerPrice,
        estimatedMargin: margin,
      },
      include: { product: true },
    });

    res.status(201).json({
      message: "Reseller link created",
      shareUrl: `/product/${product.slug}?ref=${shareCode}`,
      link,
    });
  } catch (error) {
    console.error("Create reseller link error:", error);
    res.status(500).json({ message: "Failed to create reseller link" });
  }
});

export default router;
