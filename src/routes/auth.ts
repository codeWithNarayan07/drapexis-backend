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
      documentUrl,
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
              documentUrl: documentUrl || null,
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

// In-memory reset OTP store (15-min expiry) for sandbox/demo without SMTP
const resetTokens = new Map<string, { code: string; expiresAt: number }>();

// POST /api/auth/forgot-password
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res
        .status(404)
        .json({ message: "No account found with this email" });
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    resetTokens.set(email.toLowerCase(), {
      code,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    res.json({
      message: "Password reset code generated (valid for 15 minutes)",
      // Returned for local/sandbox testing since SMTP is not configured
      resetCode: code,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to initiate password reset" });
  }
});

// POST /api/auth/reset-password
router.post("/reset-password", async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    if (!email || !code || !newPassword) {
      return res
        .status(400)
        .json({ message: "Email, reset code, and newPassword are required" });
    }

    const entry = resetTokens.get(email.toLowerCase());
    if (!entry || entry.code !== String(code) || Date.now() > entry.expiresAt) {
      return res.status(400).json({ message: "Invalid or expired reset code" });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { email },
      data: { passwordHash },
    });

    resetTokens.delete(email.toLowerCase());
    res.json({ message: "Password reset successful. You can now log in." });
  } catch (error) {
    res.status(500).json({ message: "Failed to reset password" });
  }
});

export default router;
