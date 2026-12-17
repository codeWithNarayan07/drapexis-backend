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

// GET /api/reseller/dashboard
router.get("/dashboard", async (req: AuthRequest, res) => {
  try {
    const [profile, totalLinks, orders] = await Promise.all([
      prisma.resellerProfile.findUnique({
        where: { userId: req.user!.userId },
      }),
      prisma.resellerLink.count({
        where: { resellerId: req.user!.userId },
      }),
      prisma.order.findMany({
        where: {
          resellerId: req.user!.userId,
          status: { not: "CANCELLED" },
        },
        select: {
          id: true,
          totalAmount: true,
          estimatedResellerMargin: true,
          status: true,
        },
      }),
    ]);

    const totalOrders = orders.length;
    const totalSalesValue = orders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalCommission = orders.reduce(
      (sum, o) => sum + o.estimatedResellerMargin,
      0,
    );

    res.json({
      resellerStatus: profile?.status || "PENDING",
      stats: {
        totalLinks,
        totalOrders,
        totalSalesValue,
        totalCommission,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load reseller dashboard" });
  }
});

// GET /api/reseller/orders
router.get("/orders", async (req: AuthRequest, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: { resellerId: req.user!.userId },
      include: {
        customer: { select: { name: true, email: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, images: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ orders });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch reseller orders" });
  }
});
