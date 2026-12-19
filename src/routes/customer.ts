import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate, AuthRequest } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

// GET /api/customer/profile
router.get("/profile", async (req: AuthRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
        addresses: { orderBy: { isDefault: "desc" } },
      },
    });
    res.json({ user });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch profile" });
  }
});

// --- PROFILE ---
// PUT /api/customer/profile
router.put("/profile", async (req: AuthRequest, res) => {
  try {
    const { name, phone } = req.body;
    const user = await prisma.user.update({
      where: { id: req.user!.userId },
      data: { name, phone },
      select: { id: true, name: true, email: true, phone: true, role: true },
    });
    res.json({ message: "Profile updated", user });
  } catch (error) {
    res.status(500).json({ message: "Failed to update profile" });
  }
});

// --- ADDRESSES ---
// GET /api/customer/addresses
router.get("/addresses", async (req: AuthRequest, res) => {
  const addresses = await prisma.address.findMany({
    where: { userId: req.user!.userId },
    orderBy: { isDefault: "desc" },
  });
  res.json({ addresses });
});

// POST /api/customer/addresses
router.post("/addresses", async (req: AuthRequest, res) => {
  try {
    const { fullName, phone, line1, line2, city, state, pincode, isDefault } =
      req.body;
    if (!fullName || !phone || !line1 || !city || !state || !pincode) {
      return res
        .status(400)
        .json({ message: "All required address fields must be filled" });
    }

    if (isDefault) {
      await prisma.address.updateMany({
        where: { userId: req.user!.userId },
        data: { isDefault: false },
      });
    }

    const address = await prisma.address.create({
      data: {
        userId: req.user!.userId,
        fullName,
        phone,
        line1,
        line2,
        city,
        state,
        pincode,
        isDefault: Boolean(isDefault),
      },
    });
    res.status(201).json({ message: "Address added", address });
  } catch (error) {
    res.status(500).json({ message: "Failed to add address" });
  }
});

// DELETE /api/customer/addresses/:id
router.delete("/addresses/:id", async (req: AuthRequest, res) => {
  await prisma.address.deleteMany({
    where: { id: req.params.id as string, userId: req.user!.userId },
  });
  res.json({ message: "Address deleted" });
});

// --- WISHLIST ---
// GET /api/customer/wishlist
router.get("/wishlist", async (req: AuthRequest, res) => {
  const wishlist = await prisma.wishlist.findMany({
    where: { userId: req.user!.userId },
    include: { product: true },
    orderBy: { createdAt: "desc" },
  });
  res.json({ wishlist });
});

// POST /api/customer/wishlist/toggle
router.post("/wishlist/toggle", async (req: AuthRequest, res) => {
  try {
    const { productId } = req.body;
    const existing = await prisma.wishlist.findUnique({
      where: { userId_productId: { userId: req.user!.userId, productId } },
    });

    if (existing) {
      await prisma.wishlist.delete({ where: { id: existing.id } });
      return res.json({ message: "Removed from wishlist", wishlisted: false });
    }

    await prisma.wishlist.create({
      data: { userId: req.user!.userId, productId },
    });
    res.status(201).json({ message: "Added to wishlist", wishlisted: true });
  } catch (error) {
    res.status(500).json({ message: "Failed to update wishlist" });
  }
});

export default router;
