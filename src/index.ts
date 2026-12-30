import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import authRoutes from "./routes/auth.js";
import homepageRoutes from "./routes/homepage.js";
import productRoutes from "./routes/products.js";
import customerRoutes from "./routes/customer.js";
import cartRoutes from "./routes/cart.js";
import adminRoutes from "./routes/admin.js";
import sellerRoutes from "./routes/seller.js";
import orderRoutes from "./routes/orders.js";
import resellerRoutes from "./routes/reseller.js";
import categoriesRoutes from "./routes/categories.js";
import wishlistRoutes from "./routes/wishlist.js";
import notificationRoutes from "./routes/notifications.js";
import uploadRoutes from "./routes/upload.js";
import contactRoutes from "./routes/contact.js";
import tryOnRoutes from "./routes/tryOn.js";

const app = express();
app.set("trust proxy", 1); // Ensures req.protocol is "https" in production
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Serve uploaded product images
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// Health check
app.get("/", (_req, res) => {
  res.json({ status: "OK", message: "ORMO Backend API is running 🚀" });
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/homepage", homepageRoutes);
app.use("/api/products", productRoutes);
app.use("/api/customer", customerRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/seller", sellerRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/reseller", resellerRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/try-on", tryOnRoutes);

app.listen(PORT, () => {
  console.log(`🚀 ORMO API running at http://localhost:${PORT}`);
});
