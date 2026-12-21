import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  authorizeRoles,
  AuthRequest,
} from "../middleware/auth.js";

const router = Router();
router.use(authenticate, authorizeRoles("SELLER"));

// GET /api/seller/dashboard
router.get("/dashboard", async (req: AuthRequest, res) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller)
      return res.status(404).json({ message: "Seller profile not found" });

    const [
      totalProducts,
      approvedProducts,
      activeProducts,
      pendingProducts,
      stockAgg,
      orderItems,
    ] = await Promise.all([
      prisma.product.count({ where: { sellerId: seller.id } }),
      prisma.product.count({
        where: { sellerId: seller.id, approvalStatus: "APPROVED" },
      }),
      prisma.product.count({
        where: {
          sellerId: seller.id,
          approvalStatus: "APPROVED",
          isActive: true,
        },
      }),
      prisma.product.count({
        where: { sellerId: seller.id, approvalStatus: "PENDING" },
      }),
      prisma.product.aggregate({
        where: { sellerId: seller.id },
        _sum: { stock: true },
      }),
      prisma.orderItem.findMany({
        where: {
          product: { sellerId: seller.id },
          order: { status: { not: "CANCELLED" } },
        },
        select: {
          orderId: true,
          quantity: true,
          price: true,
          order: { select: { status: true } },
        },
      }),
    ]);

    const orderStatusMap = new Map<string, string>();
    for (const item of orderItems) {
      orderStatusMap.set(item.orderId, item.order.status);
    }

    let pendingOrders = 0;
    let completedOrders = 0;
    for (const status of orderStatusMap.values()) {
      if (status === "DELIVERED") completedOrders++;
      else pendingOrders++;
    }

    const totalUnitsSold = orderItems.reduce((sum, i) => sum + i.quantity, 0);
    const totalRevenue = orderItems.reduce(
      (sum, i) => sum + i.price * i.quantity,
      0,
    );

    res.json({
      sellerStatus: seller.status,
      businessName: seller.businessName,
      stats: {
        totalProducts,
        approvedProducts,
        activeProducts,
        pendingProducts,
        availableStock: stockAgg._sum.stock ?? 0,
        totalOrders: orderStatusMap.size,
        pendingOrders,
        completedOrders,
        totalUnitsSold,
        totalRevenue,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load seller dashboard" });
  }
});

// GET /api/seller/products
router.get("/products", async (req: AuthRequest, res) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller)
      return res.status(404).json({ message: "Seller profile not found" });

    const products = await prisma.product.findMany({
      where: { sellerId: seller.id },
      include: { category: { select: { id: true, name: true, slug: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ products });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch seller products" });
  }
});

// POST /api/seller/products
router.post("/products", async (req: AuthRequest, res) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller)
      return res.status(404).json({ message: "Seller profile not found" });

    const {
      name,
      categoryId,
      description,
      specifications,
      originalPrice,
      sellingPrice,
      images = [],
      model3dUrl,
      sizes = [],
      colors = [],
      stock = 0,
    } = req.body;

    if (!name || !categoryId || !originalPrice || !sellingPrice) {
      return res.status(400).json({
        message: "Name, category, originalPrice, and sellingPrice are required",
      });
    }

    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`;
    const discountPercent = Math.round(
      ((originalPrice - sellingPrice) / originalPrice) * 100,
    );

    const product = await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId,
        name,
        slug,
        description: description || "",
        specifications: specifications || "",
        originalPrice: Number(originalPrice),
        sellingPrice: Number(sellingPrice),
        discountPercent: Math.max(0, discountPercent),
        images,
        model3dUrl: model3dUrl || null,
        sizes,
        colors,
        stock: Number(stock),
        approvalStatus: "PENDING",
      },
    });

    res
      .status(201)
      .json({ message: "Product submitted for Admin approval", product });
  } catch (error) {
    console.error("Create product error:", error);
    res.status(500).json({ message: "Failed to create product" });
  }
});

// PATCH /api/seller/products/:id (Full product edit + inventory management)
router.patch("/products/:id", async (req: AuthRequest, res) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller)
      return res.status(404).json({ message: "Seller profile not found" });

    const existing = await prisma.product.findFirst({
      where: { id: req.params.id as string, sellerId: seller.id },
    });
    if (!existing)
      return res.status(404).json({ message: "Product not found" });

    const {
      name,
      categoryId,
      description,
      specifications,
      originalPrice,
      sellingPrice,
      images,
      model3dUrl,
      sizes,
      colors,
      stock,
      isActive,
    } = req.body;

    const nextOriginal =
      originalPrice !== undefined
        ? Number(originalPrice)
        : existing.originalPrice;
    const nextSelling =
      sellingPrice !== undefined ? Number(sellingPrice) : existing.sellingPrice;
    const discountPercent =
      nextOriginal > nextSelling && nextOriginal > 0
        ? Math.round(((nextOriginal - nextSelling) / nextOriginal) * 100)
        : 0;

    const product = await prisma.product.update({
      where: { id: existing.id },
      data: {
        ...(name !== undefined && { name }),
        ...(categoryId !== undefined && { categoryId }),
        ...(description !== undefined && { description }),
        ...(specifications !== undefined && { specifications }),
        originalPrice: nextOriginal,
        sellingPrice: nextSelling,
        discountPercent,
        ...(images !== undefined && { images }),
        ...(model3dUrl !== undefined && { model3dUrl }),
        ...(sizes !== undefined && { sizes }),
        ...(colors !== undefined && { colors }),
        ...(stock !== undefined && { stock: Number(stock) }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
      },
    });

    res.json({ message: "Product updated", product });
  } catch (error) {
    res.status(500).json({ message: "Failed to update product" });
  }
});

// GET /api/seller/orders?status=DELIVERED (Customer fulfilment info + items)
router.get("/orders", async (req: AuthRequest, res) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller)
      return res.status(404).json({ message: "Seller profile not found" });

    const statusFilter = req.query.status as string | undefined;
    const validStatuses = [
      "PENDING",
      "CONFIRMED",
      "PROCESSING",
      "PACKED",
      "SHIPPED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "CANCELLED",
    ];

    const items = await prisma.orderItem.findMany({
      where: {
        product: { sellerId: seller.id },
        ...(statusFilter && validStatuses.includes(statusFilter)
          ? { order: { status: statusFilter as any } }
          : {}),
      },
      include: {
        product: { select: { id: true, name: true, images: true } },
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            paymentStatus: true,
            paymentMethod: true,
            totalAmount: true,
            createdAt: true,
            customer: { select: { name: true, email: true, phone: true } },
            address: true,
          },
        },
      },
      orderBy: { order: { createdAt: "desc" } },
    });

    res.json({ items });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch seller orders" });
  }
});

// PATCH /api/seller/orders/:id/status (Mark CONFIRMED / PROCESSING / PACKED / SHIPPED)
router.patch("/orders/:id/status", async (req: AuthRequest, res) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller)
      return res.status(404).json({ message: "Seller profile not found" });

    const { status } = req.body;
    const allowedSellerStatuses = [
      "CONFIRMED",
      "PROCESSING",
      "PACKED",
      "SHIPPED",
    ];
    if (!allowedSellerStatuses.includes(status)) {
      return res.status(400).json({
        message: `Seller can only set status to: ${allowedSellerStatuses.join(", ")}`,
      });
    }

    // Verify this order contains at least one product belonging to this seller
    const sellerItem = await prisma.orderItem.findFirst({
      where: {
        orderId: req.params.id as string,
        product: { sellerId: seller.id },
      },
    });
    if (!sellerItem) {
      return res
        .status(404)
        .json({ message: "Order not found for this seller" });
    }

    const order = await prisma.order.update({
      where: { id: req.params.id as string },
      data: { status },
    });

    res.json({ message: `Order updated to ${status}`, order });
  } catch (error) {
    res.status(500).json({ message: "Failed to update order status" });
  }
});

export default router;
