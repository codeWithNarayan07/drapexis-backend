import "dotenv/config";
import express from "express";
import cors from "cors";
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

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Health check
app.get("/", (_req, res) => {
  res.json({ status: "OK", message: "Drapexis Backend API is running 🚀" });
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

app.listen(PORT, () => {
  console.log(`🚀 Drapexis API running at http://localhost:${PORT}`);
});
