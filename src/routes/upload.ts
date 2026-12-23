import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { authenticate, authorizeRoles } from "../middleware/auth.js";

const router = Router();

const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Invalid file type. Only JPG, PNG, WEBP, and PDF are allowed.",
        ),
      );
    }
  },
});

// POST /api/upload (Authenticated Sellers, Admins, Resellers, Customers)
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "SELLER", "RESELLER", "CUSTOMER"),
  (req, res) => {
    upload.single("image")(req, res, (err: any) => {
      if (err) {
        return res
          .status(400)
          .json({ message: err.message || "File upload failed" });
      }
      if (!req.file) {
        return res
          .status(400)
          .json({ message: "No file provided (use field name 'image')" });
      }
      const baseUrl = `${req.protocol}://${req.get("host")}`;
      res.status(201).json({
        message: "File uploaded securely",
        url: `${baseUrl}/uploads/${req.file.filename}`,
        filename: req.file.filename,
        mimetype: req.file.mimetype,
        size: req.file.size,
      });
    });
  },
);

export default router;
