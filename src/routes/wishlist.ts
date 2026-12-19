import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate, AuthRequest } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

// GET /api/wishlist
router.get("/", async (req: AuthRequest, res) => {
  try {
    const wishlist = await prisma.wishlist.findMany({
      where: { userId: req.user!.userId },
      include: { product: { include: { category: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ wishlist });
  } catch (error) {
    console.error("Wishlist fetch error:", error);
    res.status(500).json({ message: "Failed to fetch wishlist" });
  }
});

// POST /api/wishlist  { productId }
router.post("/", async (req: AuthRequest, res) => {
  try {
    const { productId } = req.body;
    if (!productId) {
      return res.status(400).json({ message: "productId is required" });
    }

    const item = await prisma.wishlist.upsert({
      where: { userId_productId: { userId: req.user!.userId, productId } },
      update: {},
      create: { userId: req.user!.userId, productId },
      include: { product: true },
    });

    res.status(201).json({ message: "Added to wishlist", item });
  } catch (error) {
    console.error("Wishlist add error:", error);
    res.status(500).json({ message: "Failed to add to wishlist" });
  }
});

// DELETE /api/wishlist/:productId
router.delete("/:productId", async (req: AuthRequest, res) => {
  try {
    await prisma.wishlist.deleteMany({
      where: {
        userId: req.user!.userId,
        productId: req.params.productId as string,
      },
    });
    res.json({ message: "Removed from wishlist" });
  } catch (error) {
    console.error("Wishlist remove error:", error);
    res.status(500).json({ message: "Failed to remove from wishlist" });
  }
});

export default router;
