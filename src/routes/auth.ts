import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import { authenticate, AuthRequest } from "../middleware/auth.js";

const router = Router();

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      role = "CUSTOMER",
      // Seller fields
      businessName,
      contactPerson,
      businessAddress,
      gstin,
      // Reseller fields
      address,
    } = req.body;

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ message: "Name, email, and password are required" });
    }

    if (role === "ADMIN") {
      return res
        .status(403)
        .json({ message: "Admin accounts cannot be self-registered" });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(409).json({ message: "Email already registered" });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone,
        passwordHash,
        role,
        ...(role === "SELLER" && {
          sellerProfile: {
            create: {
              businessName: businessName || name,
              contactPerson: contactPerson || name,
              businessAddress: businessAddress || "",
              gstin: gstin || null,
              status: "PENDING",
            },
          },
        }),
        ...(role === "RESELLER" && {
          resellerProfile: {
            create: {
              address: address || "",
              status: "PENDING",
            },
          },
        }),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    res.status(201).json({
      message:
        role === "CUSTOMER"
          ? "Registration successful"
          : `${role} registration submitted. Waiting for Admin approval.`,
      user,
    });
  } catch (error) {
    console.error("Register error:", error);
    res.status(500).json({ message: "Server error during registration" });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Email and password are required" });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        sellerProfile: true,
        resellerProfile: true,
      },
    });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (!user.isActive) {
      return res
        .status(403)
        .json({ message: "Account is deactivated. Contact Admin." });
    }

    if (user.role === "SELLER" && user.sellerProfile?.status !== "APPROVED") {
      return res.status(403).json({
        message: `Seller account is ${user.sellerProfile?.status || "PENDING"}. Admin approval required.`,
      });
    }

    if (
      user.role === "RESELLER" &&
      user.resellerProfile?.status !== "APPROVED"
    ) {
      return res.status(403).json({
        message: `Reseller account is ${user.resellerProfile?.status || "PENDING"}. Admin approval required.`,
      });
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET as string,
      { expiresIn: "7d" },
    );

    res.json({
      message: "Login successful",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Server error during login" });
  }
});

// GET /api/auth/me
router.get("/me", authenticate, async (req: AuthRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      sellerProfile: true,
      resellerProfile: true,
    },
  });
  res.json({ user });
});

export default router;
