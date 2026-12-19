import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate, AuthRequest } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

// Helper to get or create a user's cart
async function getOrCreateCart(userId: string) {
  let cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) {
    cart = await prisma.cart.create({ data: { userId } });
  }
  return cart;
}

// GET /api/cart
router.get("/", async (req: AuthRequest, res) => {
  try {
    const cart = await prisma.cart.findUnique({
      where: { userId: req.user!.userId },
      include: {
        items: {
          include: { product: true },
        },
      },
    });

    const items = cart?.items || [];
    const subtotal = items.reduce(
      (sum, item) => sum + item.product.sellingPrice * item.quantity,
      0,
    );

    res.json({ items, subtotal });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch cart" });
  }
});

// POST /api/cart/add
router.post("/add", async (req: AuthRequest, res) => {
  try {
    const { productId, quantity = 1, size, color } = req.body;

    const product = await prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product || !product.isActive) {
      return res.status(404).json({ message: "Product not found" });
    }
    if (product.stock < quantity) {
      return res
        .status(400)
        .json({ message: `Only ${product.stock} left in stock` });
    }

    const cart = await getOrCreateCart(req.user!.userId);

    const existingItem = await prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId,
        size: size || null,
        color: color || null,
      },
    });

    if (existingItem) {
      const newQty = existingItem.quantity + Number(quantity);
      if (product.stock < newQty) {
        return res
          .status(400)
          .json({ message: `Only ${product.stock} left in stock` });
      }
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: newQty },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          quantity: Number(quantity),
          size: size || null,
          color: color || null,
        },
      });
    }

    res.status(201).json({ message: "Added to cart" });
  } catch (error) {
    res.status(500).json({ message: "Failed to add item to cart" });
  }
});

// PUT /api/cart/item/:itemId
router.put("/item/:itemId", async (req: AuthRequest, res) => {
  try {
    const { quantity } = req.body;
    const item = await prisma.cartItem.findUnique({
      where: { id: req.params.itemId as string },
      include: { product: true, cart: true },
    });

    if (!item || item.cart.userId !== req.user!.userId) {
      return res.status(404).json({ message: "Cart item not found" });
    }

    if (quantity <= 0) {
      await prisma.cartItem.delete({ where: { id: item.id } });
      return res.json({ message: "Item removed from cart" });
    }

    if (item.product.stock < quantity) {
      return res
        .status(400)
        .json({ message: `Only ${item.product.stock} left in stock` });
    }

    await prisma.cartItem.update({
      where: { id: item.id },
      data: { quantity: Number(quantity) },
    });

    res.json({ message: "Cart updated" });
  } catch (error) {
    res.status(500).json({ message: "Failed to update cart item" });
  }
});

// DELETE /api/cart/item/:itemId
router.delete("/item/:itemId", async (req: AuthRequest, res) => {
  const item = await prisma.cartItem.findUnique({
    where: { id: req.params.itemId as string },
    include: { cart: true },
  });

  if (item && item.cart.userId === req.user!.userId) {
    await prisma.cartItem.delete({ where: { id: item.id } });
  }
  res.json({ message: "Item removed from cart" });
});

// POST /api/cart (alias for /add to match frontend shopApi.ts)
router.post("/", async (req: AuthRequest, res) => {
  try {
    const { productId, quantity = 1, size, color } = req.body;
    if (!productId) {
      return res.status(400).json({ message: "productId is required" });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product || !product.isActive) {
      return res.status(404).json({ message: "Product not found" });
    }
    if (product.stock < Number(quantity)) {
      return res
        .status(400)
        .json({ message: `Only ${product.stock} left in stock` });
    }

    const cart = await getOrCreateCart(req.user!.userId);
    const existingItem = await prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId,
        size: size || null,
        color: color || null,
      },
    });

    if (existingItem) {
      const newQty = existingItem.quantity + Number(quantity);
      if (product.stock < newQty) {
        return res
          .status(400)
          .json({ message: `Only ${product.stock} left in stock` });
      }
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: newQty },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          quantity: Number(quantity),
          size: size || null,
          color: color || null,
        },
      });
    }

    res.status(201).json({ message: "Added to cart" });
  } catch (error) {
    res.status(500).json({ message: "Failed to add item to cart" });
  }
});

// DELETE /api/cart/:id (matches either cartItem.id or productId)
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const cart = await prisma.cart.findUnique({
      where: { userId: req.user!.userId },
    });
    if (cart) {
      const targetId = req.params.id as string;
      await prisma.cartItem.deleteMany({
        where: {
          cartId: cart.id,
          OR: [{ id: targetId }, { productId: targetId }],
        },
      });
    }
    res.json({ message: "Item removed from cart" });
  } catch (error) {
    res.status(500).json({ message: "Failed to remove item from cart" });
  }
});

export default router;
