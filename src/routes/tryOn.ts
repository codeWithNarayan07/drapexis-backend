import { Router, type Request, type Response } from "express";
import multer from "multer";
import { prisma } from "../lib/prisma.js";

const router = Router();

// Keep user photos in memory only (no persistent disk clutter or privacy risk)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB max
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only JPEG, PNG, and WebP images are supported."));
    }
  },
});

// Helper: extract a usable image URL from the product record
function getProductImageUrl(product: any): string {
  if (Array.isArray(product?.images) && product.images.length > 0) {
    const first = product.images[0];
    return typeof first === "string" ? first : first?.url || "";
  }
  return product?.imageUrl || product?.image || "";
}

// POST /api/try-on
// Expects multipart/form-data with:
//   - image: File (user photo)
//   - productId: string
router.post(
  "/",
  upload.single("image"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const file = req.file;
      const productId =
        typeof req.body?.productId === "string"
          ? req.body.productId.trim()
          : "";

      if (!file) {
        res.status(400).json({ error: "Please upload a photo to try on." });
        return;
      }

      if (!productId) {
        res.status(400).json({ error: "productId is required." });
        return;
      }

      const product = await prisma.product.findUnique({
        where: { id: productId },
        select: {
          id: true,
          name: true,
          images: true,
        },
      });

      if (!product) {
        res.status(404).json({ error: "Product not found." });
        return;
      }

      const mode = (process.env.VIRTUAL_TRYON_MODE || "mock")
        .trim()
        .toLowerCase();
      const productImageUrl = getProductImageUrl(product);

      // ---------------------------------------------------------
      // MODE: "mock" (free default — lets Sudesh test full UI flow)
      // ---------------------------------------------------------
      if (mode === "mock" || !process.env.VIRTUAL_TRYON_API_KEY) {
        // Short simulated delay so Sudesh's processing animation displays cleanly
        await new Promise((resolve) => setTimeout(resolve, 1500));

        const base64Original = `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;

        res.json({
          mode: "demo_preview",
          message:
            "Demo preview generated (free mock mode). Connect a paid AI try-on API key when approved for live neural draping.",
          productId: product.id,
          productName: product.name,
          originalImageUrl: base64Original,
          resultImageUrl: productImageUrl || base64Original,
        });
        return;
      }

      // ---------------------------------------------------------
      // MODE: "live" (placeholder for FASHN / fal.ai once approved)
      // ---------------------------------------------------------
      res.status(501).json({
        error:
          "Live AI try-on provider is not activated yet. Set VIRTUAL_TRYON_MODE=mock to use the free preview mode.",
      });
    } catch (error) {
      console.error("Virtual try-on error:", error);
      const message =
        error instanceof Error
          ? error.message
          : "Unable to process try-on request.";
      res.status(400).json({ error: message });
    }
  },
);

export default router;
