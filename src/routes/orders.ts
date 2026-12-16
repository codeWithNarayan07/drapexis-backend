import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate, AuthRequest } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

// POST /api/orders/checkout
router.post("/checkout", async (req: AuthRequest, res) => {
  try {
    const { addressId, paymentMethod = "COD", resellerCode } = req.body;
    const customerId = req.user!.userId;

    if (!addressId) {
      return res
        .status(400)
        .json({ message: "Delivery addressId is required" });
    }

    const address = await prisma.address.findFirst({
      where: { id: addressId as string, userId: customerId },
    });
    if (!address) {
      return res.status(404).json({ message: "Delivery address not found" });
    }

    const cart = await prisma.cart.findUnique({
      where: { userId: customerId },
      include: { items: { include: { product: true } } },
    });

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: "Your cart is empty" });
    }

    // Validate stock for all items
    for (const item of cart.items) {
      if (item.product.stock < item.quantity) {
        return res.status(400).json({
          message: `Insufficient stock for ${item.product.name} (only ${item.product.stock} left)`,
        });
      }
    }

    const subtotal = cart.items.reduce(
      (sum, item) => sum + item.product.sellingPrice * item.quantity,
      0,
    );
    const totalAmount = subtotal;
    const orderNumber = `DRP-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    // Check if a valid reseller shareCode was passed
    let resellerId: string | null = null;
    let estimatedResellerMargin = 0;

    if (resellerCode) {
      const link = await prisma.resellerLink.findUnique({
        where: { shareCode: resellerCode as string },
      });
      if (link) {
        resellerId = link.resellerId;
        estimatedResellerMargin = link.estimatedMargin;
      }
    }

    // Create order, deduct stock, and clear cart in one transaction
    const order = await prisma.$transaction(async (tx) => {
      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          customerId,
          addressId: address.id,
          resellerId,
          estimatedResellerMargin,
          subtotal,
          totalAmount,
          paymentMethod,
          status: "PENDING",
          items: {
            create: cart.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              price: item.product.sellingPrice,
              size: item.size,
              color: item.color,
            })),
          },
        },
        include: { items: { include: { product: true } }, address: true },
      });

      for (const item of cart.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { decrement: item.quantity } },
        });
      }

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      return createdOrder;
    });

    res.status(201).json({
      message: "Order placed successfully",
      order,
    });
  } catch (error) {
    console.error("Checkout error:", error);
    res.status(500).json({ message: "Failed to place order" });
  }
});

// GET /api/orders/my-orders
router.get("/my-orders", async (req: AuthRequest, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.user!.userId },
      include: {
        items: {
          include: {
            product: {
              select: { id: true, name: true, slug: true, images: true },
            },
          },
        },
        address: true,
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ orders });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch orders" });
  }
});

// GET /api/orders/:id
router.get("/:id", async (req: AuthRequest, res) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id as string, customerId: req.user!.userId },
      include: {
        items: { include: { product: true } },
        address: true,
      },
    });
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json({ order });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch order details" });
  }
});

export default router;
