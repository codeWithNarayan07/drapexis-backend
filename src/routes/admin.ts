import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate, authorizeRoles } from "../middleware/auth.js";

const router = Router();
router.use(authenticate, authorizeRoles("ADMIN"));

// ==========================================
// 6.1 ADMIN DASHBOARD
// ==========================================
router.get("/dashboard", async (_req, res) => {
  try {
    const [
      totalUsers,
      totalCustomers,
      totalSellers,
      totalResellers,
      pendingSellers,
      pendingResellers,
      pendingProducts,
      totalProducts,
      orders,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { role: "CUSTOMER" } }),
      prisma.sellerProfile.count(),
      prisma.resellerProfile.count(),
      prisma.sellerProfile.count({ where: { status: "PENDING" } }),
      prisma.resellerProfile.count({ where: { status: "PENDING" } }),
      prisma.product.count({ where: { approvalStatus: "PENDING" } }),
      prisma.product.count(),
      prisma.order.findMany({
        select: { totalAmount: true, status: true },
      }),
    ]);

    const activeOrders = orders.filter((o) => o.status !== "CANCELLED");
    const totalOrders = orders.length;
    const completedOrders = orders.filter(
      (o) => o.status === "DELIVERED",
    ).length;
    const pendingOrders = activeOrders.filter(
      (o) => o.status !== "DELIVERED",
    ).length;
    const totalRevenue = activeOrders.reduce(
      (sum, o) => sum + o.totalAmount,
      0,
    );

    res.json({
      stats: {
        totalUsers,
        totalCustomers,
        totalSellers,
        totalResellers,
        pendingSellers,
        pendingResellers,
        pendingProducts,
        totalProducts,
        totalOrders,
        pendingOrders,
        completedOrders,
        totalRevenue,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load admin dashboard" });
  }
});

// ==========================================
// 6.2 CUSTOMER & USER ACCOUNT MANAGEMENT
// ==========================================
router.get("/customers", async (_req, res) => {
  try {
    const customers = await prisma.user.findMany({
      where: { role: "CUSTOMER" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        _count: { select: { customerOrders: true, addresses: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ customers });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch customers" });
  }
});

router.get("/customers/:id", async (req, res) => {
  try {
    const customer = await prisma.user.findFirst({
      where: { id: req.params.id as string, role: "CUSTOMER" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        addresses: true,
        customerOrders: {
          include: {
            items: {
              include: { product: { select: { id: true, name: true } } },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!customer)
      return res.status(404).json({ message: "Customer not found" });
    res.json({ customer });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch customer details" });
  }
});

// Activate / Deactivate any user account (Customer, Seller, or Reseller)
router.patch("/users/:id/status", async (req, res) => {
  try {
    const { isActive } = req.body;
    if (typeof isActive !== "boolean") {
      return res
        .status(400)
        .json({ message: "isActive (boolean) is required" });
    }
    const user = await prisma.user.update({
      where: { id: req.params.id as string },
      data: { isActive },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
    res.json({
      message: `Account ${isActive ? "activated" : "deactivated"}`,
      user,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to update user account status" });
  }
});

// ==========================================
// 6.3 SELLER MANAGEMENT
// ==========================================
router.get("/sellers", async (_req, res) => {
  const sellers = await prisma.sellerProfile.findMany({
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
        },
      },
      _count: { select: { products: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  res.json({ sellers });
});

router.get("/sellers/:id", async (req, res) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { id: req.params.id as string },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isActive: true,
          },
        },
        products: {
          include: { category: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!seller) return res.status(404).json({ message: "Seller not found" });

    const orderItems = await prisma.orderItem.findMany({
      where: { product: { sellerId: seller.id } },
      include: {
        product: { select: { id: true, name: true } },
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            totalAmount: true,
            createdAt: true,
          },
        },
      },
      orderBy: { order: { createdAt: "desc" } },
    });

    res.json({ seller, orderItems });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch seller details" });
  }
});

router.patch("/sellers/:id/status", async (req, res) => {
  try {
    const { status } = req.body;
    if (!["APPROVED", "REJECTED", "PENDING"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }
    const seller = await prisma.sellerProfile.update({
      where: { id: req.params.id as string },
      data: { status },
    });
    res.json({ message: `Seller ${status.toLowerCase()}`, seller });
  } catch (error) {
    res.status(500).json({ message: "Failed to update seller status" });
  }
});

// ==========================================
// 6.4 RESELLER MANAGEMENT
// ==========================================
router.get("/resellers", async (_req, res) => {
  const resellers = await prisma.resellerProfile.findMany({
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          _count: { select: { resellerLinks: true, resellerOrders: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  res.json({ resellers });
});

router.get("/resellers/:id", async (req, res) => {
  try {
    const reseller = await prisma.resellerProfile.findUnique({
      where: { id: req.params.id as string },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isActive: true,
            resellerLinks: {
              include: {
                product: {
                  select: { id: true, name: true, sellingPrice: true },
                },
              },
              orderBy: { createdAt: "desc" },
            },
            resellerOrders: {
              select: {
                id: true,
                orderNumber: true,
                totalAmount: true,
                estimatedResellerMargin: true,
                status: true,
                createdAt: true,
              },
              orderBy: { createdAt: "desc" },
            },
          },
        },
      },
    });
    if (!reseller)
      return res.status(404).json({ message: "Reseller not found" });

    const activeOrders = reseller.user.resellerOrders.filter(
      (o) => o.status !== "CANCELLED",
    );
    const totalSales = activeOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalGrossMargin = activeOrders.reduce(
      (s, o) => s + o.estimatedResellerMargin,
      0,
    );

    res.json({
      reseller,
      salesSummary: {
        totalSharedProducts: reseller.user.resellerLinks.length,
        totalOrders: activeOrders.length,
        totalSales,
        totalGrossMargin,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch reseller details" });
  }
});

router.patch("/resellers/:id/status", async (req, res) => {
  try {
    const { status } = req.body;
    if (!["APPROVED", "REJECTED", "PENDING"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }
    const reseller = await prisma.resellerProfile.update({
      where: { id: req.params.id as string },
      data: { status },
    });
    res.json({ message: `Reseller ${status.toLowerCase()}`, reseller });
  } catch (error) {
    res.status(500).json({ message: "Failed to update reseller status" });
  }
});

// ==========================================
// 6.5 PRODUCT & CATEGORY MANAGEMENT
// ==========================================
router.get("/products", async (req, res) => {
  try {
    const status = req.query.status as string | undefined;
    const where =
      status && ["PENDING", "APPROVED", "REJECTED"].includes(status)
        ? { approvalStatus: status as "PENDING" | "APPROVED" | "REJECTED" }
        : {};

    const products = await prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true } },
        seller: {
          select: {
            id: true,
            businessName: true,
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ products });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch products for admin" });
  }
});

router.post("/products", async (req, res) => {
  try {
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
      isFeatured = false,
      isTrending = false,
      isNewArrival = false,
      isBestSeller = false,
    } = req.body;

    if (!name || !categoryId || !originalPrice || !sellingPrice) {
      return res.status(400).json({
        message:
          "name, categoryId, originalPrice, and sellingPrice are required",
      });
    }

    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`;
    const discountPercent = Math.max(
      0,
      Math.round(
        ((Number(originalPrice) - Number(sellingPrice)) /
          Number(originalPrice)) *
          100,
      ),
    );

    const product = await prisma.product.create({
      data: {
        categoryId,
        name,
        slug,
        description: description || "",
        specifications: specifications || "",
        originalPrice: Number(originalPrice),
        sellingPrice: Number(sellingPrice),
        discountPercent,
        images,
        model3dUrl: model3dUrl || null,
        sizes,
        colors,
        stock: Number(stock),
        isFeatured: Boolean(isFeatured),
        isTrending: Boolean(isTrending),
        isNewArrival: Boolean(isNewArrival),
        isBestSeller: Boolean(isBestSeller),
        approvalStatus: "APPROVED",
      },
    });

    res.status(201).json({ message: "Product created", product });
  } catch (error) {
    res.status(500).json({ message: "Failed to create product" });
  }
});

router.patch("/products/:id", async (req, res) => {
  try {
    const existing = await prisma.product.findUnique({
      where: { id: req.params.id as string },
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
      isFeatured,
      isTrending,
      isNewArrival,
      isBestSeller,
      isActive,
      approvalStatus,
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
        ...(isFeatured !== undefined && { isFeatured: Boolean(isFeatured) }),
        ...(isTrending !== undefined && { isTrending: Boolean(isTrending) }),
        ...(isNewArrival !== undefined && {
          isNewArrival: Boolean(isNewArrival),
        }),
        ...(isBestSeller !== undefined && {
          isBestSeller: Boolean(isBestSeller),
        }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
        ...(approvalStatus !== undefined && { approvalStatus }),
      },
    });

    res.json({ message: "Product updated", product });
  } catch (error) {
    res.status(500).json({ message: "Failed to update product" });
  }
});

router.patch("/products/:id/status", async (req, res) => {
  try {
    const { approvalStatus } = req.body;
    if (!["APPROVED", "REJECTED", "PENDING"].includes(approvalStatus)) {
      return res.status(400).json({ message: "Invalid approval status" });
    }
    const product = await prisma.product.update({
      where: { id: req.params.id as string },
      data: { approvalStatus },
    });
    res.json({ message: `Product ${approvalStatus.toLowerCase()}`, product });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Failed to update product approval status" });
  }
});

router.delete("/products/:id", async (req, res) => {
  try {
    const product = await prisma.product.update({
      where: { id: req.params.id as string },
      data: { isActive: false },
    });
    res.json({ message: "Product deactivated", product });
  } catch (error) {
    res.status(500).json({ message: "Failed to deactivate product" });
  }
});

// Category Management (including Category Banners)
router.get("/categories", async (_req, res) => {
  const categories = await prisma.category.findMany({
    include: { _count: { select: { products: true } } },
    orderBy: { sortOrder: "asc" },
  });
  res.json({ categories });
});

router.post("/categories", async (req, res) => {
  try {
    const { name, bannerUrl, model3dUrl, sortOrder = 0 } = req.body;
    if (!name)
      return res.status(400).json({ message: "Category name is required" });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const category = await prisma.category.create({
      data: {
        name,
        slug,
        bannerUrl: bannerUrl || null,
        model3dUrl: model3dUrl || null,
        sortOrder: Number(sortOrder),
      },
    });
    res.status(201).json({ message: "Category created", category });
  } catch (error) {
    res.status(500).json({ message: "Failed to create category" });
  }
});

router.patch("/categories/:id", async (req, res) => {
  try {
    const { name, bannerUrl, model3dUrl, sortOrder } = req.body;
    const category = await prisma.category.update({
      where: { id: req.params.id as string },
      data: {
        ...(name !== undefined && { name }),
        ...(bannerUrl !== undefined && { bannerUrl }),
        ...(model3dUrl !== undefined && { model3dUrl }),
        ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
      },
    });
    res.json({ message: "Category updated", category });
  } catch (error) {
    res.status(500).json({ message: "Failed to update category" });
  }
});

// ==========================================
// 6.6 ORDER MANAGEMENT
// ==========================================
router.get("/orders", async (_req, res) => {
  try {
    const orders = await prisma.order.findMany({
      include: {
        customer: {
          select: { id: true, name: true, email: true, phone: true },
        },
        reseller: { select: { id: true, name: true, email: true } },
        address: true,
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                images: true,
                seller: { select: { id: true, businessName: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ orders });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch orders" });
  }
});

router.patch("/orders/:id/status", async (req, res) => {
  try {
    const { status } = req.body;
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
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid order status" });
    }

    const order = await prisma.order.update({
      where: { id: req.params.id as string },
      data: { status },
    });
    res.json({ message: `Order marked ${status}`, order });
  } catch (error) {
    res.status(500).json({ message: "Failed to update order status" });
  }
});

// ==========================================
// 6.7 WEBSITE MANAGEMENT (BANNERS & COUPONS)
// ==========================================
router.get("/banners", async (_req, res) => {
  const banners = await prisma.banner.findMany({
    orderBy: { sortOrder: "asc" },
  });
  res.json({ banners });
});

router.post("/banners", async (req, res) => {
  try {
    const {
      title,
      subtitle,
      badgeText,
      imageUrl,
      model3dUrl,
      linkUrl,
      type = "HERO",
      sortOrder = 0,
    } = req.body;
    if (!title || !imageUrl || !linkUrl) {
      return res
        .status(400)
        .json({ message: "title, imageUrl, and linkUrl are required" });
    }
    const banner = await prisma.banner.create({
      data: {
        title,
        subtitle: subtitle || null,
        badgeText: badgeText || null,
        imageUrl,
        model3dUrl: model3dUrl || null,
        linkUrl,
        type,
        sortOrder: Number(sortOrder),
      },
    });
    res.status(201).json({ message: "Banner created", banner });
  } catch (error) {
    res.status(500).json({ message: "Failed to create banner" });
  }
});

router.patch("/banners/:id", async (req, res) => {
  try {
    const banner = await prisma.banner.update({
      where: { id: req.params.id as string },
      data: req.body,
    });
    res.json({ message: "Banner updated", banner });
  } catch (error) {
    res.status(500).json({ message: "Failed to update banner" });
  }
});

router.delete("/banners/:id", async (req, res) => {
  try {
    await prisma.banner.delete({ where: { id: req.params.id as string } });
    res.json({ message: "Banner deleted" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete banner" });
  }
});

router.get("/coupons", async (_req, res) => {
  const coupons = await prisma.coupon.findMany({ orderBy: { code: "asc" } });
  res.json({ coupons });
});

router.post("/coupons", async (req, res) => {
  try {
    const {
      code,
      discountType = "PERCENT",
      discountValue,
      minOrderAmount = 0,
      expiresAt,
    } = req.body;
    if (!code || !discountValue) {
      return res
        .status(400)
        .json({ message: "code and discountValue are required" });
    }
    const coupon = await prisma.coupon.create({
      data: {
        code: String(code).toUpperCase(),
        discountType,
        discountValue: Number(discountValue),
        minOrderAmount: Number(minOrderAmount),
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
    });
    res.status(201).json({ message: "Coupon created", coupon });
  } catch (error) {
    res.status(500).json({ message: "Failed to create coupon" });
  }
});

router.patch("/coupons/:id", async (req, res) => {
  try {
    const coupon = await prisma.coupon.update({
      where: { id: req.params.id as string },
      data: req.body,
    });
    res.json({ message: "Coupon updated", coupon });
  } catch (error) {
    res.status(500).json({ message: "Failed to update coupon" });
  }
});

router.delete("/coupons/:id", async (req, res) => {
  try {
    await prisma.coupon.delete({ where: { id: req.params.id as string } });
    res.json({ message: "Coupon deleted" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete coupon" });
  }
});

// ==========================================
// 6.X CONTACT ENQUIRIES (ORMO Support)
// ==========================================
const VALID_ENQUIRY_STATUSES = ["NEW", "IN_PROGRESS", "RESOLVED"] as const;
type ValidEnquiryStatus = (typeof VALID_ENQUIRY_STATUSES)[number];

// GET /api/admin/enquiries?status=NEW|IN_PROGRESS|RESOLVED
router.get("/enquiries", async (req, res) => {
  try {
    const rawStatus =
      typeof req.query.status === "string"
        ? req.query.status.trim().toUpperCase()
        : "";

    if (
      rawStatus &&
      !VALID_ENQUIRY_STATUSES.includes(rawStatus as ValidEnquiryStatus)
    ) {
      res.status(400).json({
        error: "Invalid status filter. Use NEW, IN_PROGRESS, or RESOLVED.",
      });
      return;
    }

    const where = rawStatus
      ? { status: rawStatus as ValidEnquiryStatus }
      : undefined;

    const [enquiries, newCount, inProgressCount, resolvedCount] =
      await Promise.all([
        prisma.contactEnquiry.findMany({
          where,
          orderBy: { createdAt: "desc" },
        }),
        prisma.contactEnquiry.count({ where: { status: "NEW" } }),
        prisma.contactEnquiry.count({ where: { status: "IN_PROGRESS" } }),
        prisma.contactEnquiry.count({ where: { status: "RESOLVED" } }),
      ]);

    res.json({
      total: newCount + inProgressCount + resolvedCount,
      counts: {
        NEW: newCount,
        IN_PROGRESS: inProgressCount,
        RESOLVED: resolvedCount,
      },
      enquiries,
    });
  } catch (error) {
    console.error("Admin get enquiries error:", error);
    res.status(500).json({ error: "Failed to fetch contact enquiries." });
  }
});

// PATCH /api/admin/enquiries/:id — update status
router.patch("/enquiries/:id", async (req, res) => {
  try {
    const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
    const status =
      typeof req.body?.status === "string"
        ? req.body.status.trim().toUpperCase()
        : "";

    if (!id) {
      res.status(400).json({ error: "Invalid enquiry ID." });
      return;
    }

    if (!VALID_ENQUIRY_STATUSES.includes(status as ValidEnquiryStatus)) {
      res.status(400).json({
        error: "Invalid status. Use NEW, IN_PROGRESS, or RESOLVED.",
      });
      return;
    }

    const existing = await prisma.contactEnquiry.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      res.status(404).json({ error: "Enquiry not found." });
      return;
    }

    const enquiry = await prisma.contactEnquiry.update({
      where: { id },
      data: { status: status as ValidEnquiryStatus },
    });

    res.json({ message: "Enquiry status updated.", enquiry });
  } catch (error) {
    console.error("Admin update enquiry error:", error);
    res.status(500).json({ error: "Failed to update enquiry status." });
  }
});

// DELETE /api/admin/enquiries/:id — remove spam or test entries
router.delete("/enquiries/:id", async (req, res) => {
  try {
    const id = typeof req.params.id === "string" ? req.params.id.trim() : "";

    if (!id) {
      res.status(400).json({ error: "Invalid enquiry ID." });
      return;
    }

    const existing = await prisma.contactEnquiry.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      res.status(404).json({ error: "Enquiry not found." });
      return;
    }

    await prisma.contactEnquiry.delete({ where: { id } });

    res.json({ message: "Enquiry deleted." });
  } catch (error) {
    console.error("Admin delete enquiry error:", error);
    res.status(500).json({ error: "Failed to delete enquiry." });
  }
});

export default router;
