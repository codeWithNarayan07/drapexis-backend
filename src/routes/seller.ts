import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  authorizeRoles,
  AuthRequest,
} from "../middleware/auth.js";

const router = Router();
router.use(authenticate, authorizeRoles("SELLER"));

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

// PATCH /api/seller/products/:id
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

    const { sellingPrice, stock, isActive } = req.body;
    const product = await prisma.product.update({
      where: { id: existing.id },
      data: {
        ...(sellingPrice !== undefined && {
          sellingPrice: Number(sellingPrice),
        }),
        ...(stock !== undefined && { stock: Number(stock) }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
      },
    });

    res.json({ message: "Product updated", product });
  } catch (error) {
    res.status(500).json({ message: "Failed to update product" });
  }
});

export default router;

// GET /api/seller/dashboard
router.get("/dashboard", async (req: AuthRequest, res) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller)
      return res.status(404).json({ message: "Seller profile not found" });

    const [totalProducts, approvedProducts, pendingProducts, orderItems] =
      await Promise.all([
        prisma.product.count({ where: { sellerId: seller.id } }),
        prisma.product.count({
          where: { sellerId: seller.id, approvalStatus: "APPROVED" },
        }),
        prisma.product.count({
          where: { sellerId: seller.id, approvalStatus: "PENDING" },
        }),
        prisma.orderItem.findMany({
          where: {
            product: { sellerId: seller.id },
            order: { status: { not: "CANCELLED" } },
          },
          select: { orderId: true, quantity: true, price: true },
        }),
      ]);

    const uniqueOrderIds = new Set(orderItems.map((i) => i.orderId));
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
        pendingProducts,
        totalOrders: uniqueOrderIds.size,
        totalUnitsSold,
        totalRevenue,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load seller dashboard" });
  }
});

// GET /api/seller/orders
router.get("/orders", async (req: AuthRequest, res) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller)
      return res.status(404).json({ message: "Seller profile not found" });

    const items = await prisma.orderItem.findMany({
      where: { product: { sellerId: seller.id } },
      include: {
        product: { select: { id: true, name: true, images: true } },
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            paymentStatus: true,
            createdAt: true,
            customer: { select: { name: true, email: true } },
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
