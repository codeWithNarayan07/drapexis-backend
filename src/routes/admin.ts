import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate, authorizeRoles } from "../middleware/auth.js";

const router = Router();
router.use(authenticate, authorizeRoles("ADMIN"));

// GET /api/admin/dashboard
router.get("/dashboard", async (_req, res) => {
  try {
    const [
      totalUsers,
      pendingSellers,
      pendingResellers,
      pendingProducts,
      totalProducts,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.sellerProfile.count({ where: { status: "PENDING" } }),
      prisma.resellerProfile.count({ where: { status: "PENDING" } }),
      prisma.product.count({ where: { approvalStatus: "PENDING" } }),
      prisma.product.count(),
    ]);

    res.json({
      stats: {
        totalUsers,
        pendingSellers,
        pendingResellers,
        pendingProducts,
        totalProducts,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load admin dashboard" });
  }
});

// GET /api/admin/sellers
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
    },
    orderBy: { createdAt: "desc" },
  });
  res.json({ sellers });
});

// PATCH /api/admin/sellers/:id/status  (Body: { "status": "APPROVED" | "REJECTED" })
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

// GET /api/admin/resellers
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
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  res.json({ resellers });
});

// PATCH /api/admin/resellers/:id/status  (Body: { "status": "APPROVED" | "REJECTED" })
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

// PATCH /api/admin/products/:id/status  (Body: { "approvalStatus": "APPROVED" | "REJECTED" })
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

export default router;

// GET /api/admin/products?status=PENDING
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
