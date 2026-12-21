import { Router } from "express";
import crypto from "crypto";
import { prisma } from "../lib/prisma.js";
import { authenticate, AuthRequest } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

// Shared checkout handler for POST /api/orders and POST /api/orders/checkout
async function handleCheckout(req: AuthRequest, res: any) {
  try {
    const {
      addressId,
      shippingAddress,
      paymentMethod = "COD",
      resellerCode,
    } = req.body;
    const customerId = req.user!.userId;

    let resolvedAddressId = addressId as string | undefined;

    if (resolvedAddressId) {
      const existing = await prisma.address.findFirst({
        where: { id: resolvedAddressId, userId: customerId },
      });
      if (!existing) {
        return res.status(404).json({ message: "Delivery address not found" });
      }
    } else if (shippingAddress) {
      const { fullName, phone, line1, line2, city, state, pincode } =
        shippingAddress;
      if (!fullName || !phone || !line1 || !city || !state || !pincode) {
        return res.status(400).json({
          message: "All required shippingAddress fields must be filled",
        });
      }
      const createdAddress = await prisma.address.create({
        data: {
          userId: customerId,
          fullName,
          phone,
          line1,
          line2: line2 || "",
          city,
          state,
          pincode,
        },
      });
      resolvedAddressId = createdAddress.id;
    } else {
      return res.status(400).json({
        message: "Either addressId or shippingAddress is required",
      });
    }

    const cart = await prisma.cart.findUnique({
      where: { userId: customerId },
      include: { items: { include: { product: true } } },
    });

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: "Your cart is empty" });
    }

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

    const order = await prisma.$transaction(async (tx) => {
      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          customerId,
          addressId: resolvedAddressId!,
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
}

router.post("/", handleCheckout);
router.post("/checkout", handleCheckout);

// GET /api/orders & GET /api/orders/my-orders
async function getMyOrders(req: AuthRequest, res: any) {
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
}

router.get("/", getMyOrders);
router.get("/my-orders", getMyOrders);

// POST /api/orders/:id/payment/create (Razorpay Sandbox Order)
router.post("/:id/payment/create", async (req: AuthRequest, res) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id as string, customerId: req.user!.userId },
    });
    if (!order) return res.status(404).json({ message: "Order not found" });

    const amountPaise = Math.round(order.totalAmount * 100);
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (keyId && keySecret) {
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: "INR",
          receipt: order.orderNumber,
        }),
      });
      const rzpOrder = await rzpRes.json();
      if (!rzpRes.ok) {
        return res.status(502).json({
          message: "Razorpay order creation failed",
          details: rzpOrder,
        });
      }
      return res.json({
        mode: "RAZORPAY_TEST",
        keyId,
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        orderId: order.id,
        orderNumber: order.orderNumber,
      });
    }

    // Fallback sandbox mode when Razorpay keys are not set in .env
    res.json({
      mode: "SANDBOX_MOCK",
      keyId: "rzp_test_sandbox",
      razorpayOrderId: `order_sandbox_${order.orderNumber}`,
      amount: amountPaise,
      currency: "INR",
      orderId: order.id,
      orderNumber: order.orderNumber,
    });
  } catch (error) {
    console.error("Payment create error:", error);
    res.status(500).json({ message: "Failed to initiate payment" });
  }
});

// POST /api/orders/:id/payment/verify (Verify Razorpay Signature & Mark PAID)
router.post("/:id/payment/verify", async (req: AuthRequest, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      req.body;

    const order = await prisma.order.findFirst({
      where: { id: req.params.id as string, customerId: req.user!.userId },
    });
    if (!order) return res.status(404).json({ message: "Order not found" });

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const isMockOrder = String(razorpay_order_id || "").startsWith(
      "order_sandbox_",
    );

    if (keySecret && !isMockOrder) {
      const expectedSignature = crypto
        .createHmac("sha256", keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");

      if (expectedSignature !== razorpay_signature) {
        return res.status(400).json({ message: "Invalid payment signature" });
      }
    }

    const updatedOrder = await prisma.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: "PAID",
        paymentMethod: "RAZORPAY",
        status: "CONFIRMED",
      },
    });

    res.json({
      message: "Payment verified and order confirmed",
      order: updatedOrder,
    });
  } catch (error) {
    console.error("Payment verify error:", error);
    res.status(500).json({ message: "Failed to verify payment" });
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
