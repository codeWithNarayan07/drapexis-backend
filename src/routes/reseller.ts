import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  authorizeRoles,
  AuthRequest,
} from "../middleware/auth.js";

const router = Router();
router.use(authenticate, authorizeRoles("RESELLER"));

const MARGIN_DISCLAIMER =
  "Estimated gross margin only. Final payable earnings depend on shipping charges, discounts, taxes, commissions, and returns (Phase 2 settlements).";

const MAX_MARKUP_PERCENT = 100; // Reseller can add up to 100% above base sellingPrice

function buildShareUrls(
  productName: string,
  slug: string,
  shareCode: string,
  resellerPrice: number,
) {
  const frontendBase = process.env.FRONTEND_URL || "http://localhost:3000";
  const sharePath = `/product/${slug}?ref=${shareCode}`;
  const fullShareUrl = `${frontendBase}${sharePath}`;
  const whatsappText = encodeURIComponent(
    `Check out ${productName} at ₹${resellerPrice} on Drapexis! Shop here: ${fullShareUrl}`,
  );
  return {
    shareUrl: sharePath,
    fullShareUrl,
    whatsappShareUrl: `https://wa.me/?text=${whatsappText}`,
  };
}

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
          orderNumber: true,
          totalAmount: true,
          estimatedResellerMargin: true,
          status: true,
          paymentStatus: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const totalOrders = orders.length;
    const totalSalesValue = orders.reduce((sum, o) => sum + o.totalAmount, 0);
    const grossMargin = orders.reduce(
      (sum, o) => sum + o.estimatedResellerMargin,
      0,
    );

    const completedList = orders.filter((o) => o.status === "DELIVERED");
    const pendingList = orders.filter((o) => o.status !== "DELIVERED");

    const completedOrders = completedList.length;
    const completedEarnings = completedList.reduce(
      (sum, o) => sum + o.estimatedResellerMargin,
      0,
    );
    const pendingEarnings = pendingList.reduce(
      (sum, o) => sum + o.estimatedResellerMargin,
      0,
    );

    res.json({
      resellerStatus: profile?.status || "PENDING",
      stats: {
        totalLinks,
        totalSharedProducts: totalLinks,
        totalOrders,
        completedOrders,
        totalSales: totalSalesValue,
        totalSalesValue,
        grossMargin,
        totalCommission: grossMargin,
        pendingEarnings,
        completedEarnings,
      },
      salesHistory: orders.slice(0, 10),
      disclaimer: MARGIN_DISCLAIMER,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load reseller dashboard" });
  }
});

// GET /api/reseller/catalog (Available products for reselling + pricing rules)
router.get("/catalog", async (req: AuthRequest, res) => {
  try {
    const search = (req.query.search as string | undefined)?.trim();
    const products = await prisma.product.findMany({
      where: {
        isActive: true,
        approvalStatus: "APPROVED",
        stock: { gt: 0 },
        ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({
      pricingRules: {
        minMargin: 1,
        maxMarkupPercent: MAX_MARKUP_PERCENT,
      },
      disclaimer: MARGIN_DISCLAIMER,
      products,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch reseller catalog" });
  }
});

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
            originalPrice: true,
            sellingPrice: true,
            images: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const formatted = links.map((link) => ({
      ...link,
      ...buildShareUrls(
        link.product.name,
        link.product.slug,
        link.shareCode,
        link.resellerPrice,
      ),
    }));

    res.json({ links: formatted, disclaimer: MARGIN_DISCLAIMER });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch reseller links" });
  }
});

// POST /api/reseller/links (Accepts either resellerPrice or estimatedMargin)
router.post("/links", async (req: AuthRequest, res) => {
  try {
    const {
      productId,
      resellerPrice: requestedPrice,
      estimatedMargin,
    } = req.body;
    if (!productId) {
      return res.status(400).json({ message: "productId is required" });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId as string },
    });
    if (
      !product ||
      !product.isActive ||
      product.approvalStatus !== "APPROVED"
    ) {
      return res
        .status(404)
        .json({ message: "Product not found or unavailable" });
    }

    const basePrice = product.sellingPrice;
    const maxAllowedPrice = Math.round(
      basePrice * (1 + MAX_MARKUP_PERCENT / 100),
    );

    let finalResellerPrice: number;
    let margin: number;

    if (requestedPrice !== undefined && requestedPrice !== "") {
      finalResellerPrice = Number(requestedPrice);
      margin = finalResellerPrice - basePrice;
    } else {
      margin = Number(estimatedMargin ?? 100);
      finalResellerPrice = basePrice + margin;
    }

    if (Number.isNaN(finalResellerPrice) || margin <= 0) {
      return res.status(400).json({
        message: `Reseller selling price must be greater than base price (₹${basePrice})`,
      });
    }

    if (finalResellerPrice > maxAllowedPrice) {
      return res.status(400).json({
        message: `Reseller selling price cannot exceed ₹${maxAllowedPrice} (max ${MAX_MARKUP_PERCENT}% markup)`,
      });
    }

    const shareCode = `DRP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const link = await prisma.resellerLink.create({
      data: {
        resellerId: req.user!.userId,
        productId: product.id,
        shareCode,
        resellerPrice: finalResellerPrice,
        estimatedMargin: margin,
      },
      include: { product: true },
    });

    const shareUrls = buildShareUrls(
      product.name,
      product.slug,
      shareCode,
      finalResellerPrice,
    );

    res.status(201).json({
      message: "Reseller link created",
      ...shareUrls,
      disclaimer: MARGIN_DISCLAIMER,
      link,
    });
  } catch (error) {
    console.error("Create reseller link error:", error);
    res.status(500).json({ message: "Failed to create reseller link" });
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
            product: {
              select: { id: true, name: true, slug: true, images: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const activeOrders = orders.filter((o) => o.status !== "CANCELLED");
    const totalGrossMargin = activeOrders.reduce(
      (sum, o) => sum + o.estimatedResellerMargin,
      0,
    );
    const completedEarnings = activeOrders
      .filter((o) => o.status === "DELIVERED")
      .reduce((sum, o) => sum + o.estimatedResellerMargin, 0);

    res.json({
      orders,
      earningsSummary: {
        totalGrossMargin,
        completedEarnings,
        pendingEarnings: totalGrossMargin - completedEarnings,
      },
      disclaimer: MARGIN_DISCLAIMER,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch reseller orders" });
  }
});

export default router;
