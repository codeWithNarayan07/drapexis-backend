import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma.js";
import { sendContactEnquiryEmail } from "../lib/mailer.js";

const router = Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/contact — public contact enquiry submission
router.post("/", async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body ?? {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone =
      typeof body.phone === "string" && body.phone.trim()
        ? body.phone.trim()
        : null;
    const subject =
      typeof body.subject === "string" && body.subject.trim()
        ? body.subject.trim()
        : null;
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (name.length < 2 || name.length > 100) {
      res
        .status(400)
        .json({ error: "Please enter a valid name (2–100 characters)." });
      return;
    }

    if (!EMAIL_REGEX.test(email) || email.length > 150) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }

    if (phone && phone.length > 20) {
      res
        .status(400)
        .json({ error: "Phone number must be 20 characters or fewer." });
      return;
    }

    if (subject && subject.length > 150) {
      res
        .status(400)
        .json({ error: "Subject must be 150 characters or fewer." });
      return;
    }

    if (message.length < 10 || message.length > 2000) {
      res
        .status(400)
        .json({ error: "Message must be between 10 and 2000 characters." });
      return;
    }

    const enquiry = await prisma.contactEnquiry.create({
      data: {
        name,
        email,
        phone,
        subject,
        message,
        status: "NEW",
      },
      select: {
        id: true,
        createdAt: true,
      },
    });

    try {
      await sendContactEnquiryEmail({
        id: enquiry.id,
        name,
        email,
        phone,
        subject,
        message,
        createdAt: enquiry.createdAt,
      });
    } catch (mailError) {
      console.error("Failed to forward contact enquiry email:", mailError);
    }

    res.status(201).json({
      message: "Thank you for contacting ORMO. We have received your message.",
      enquiry,
    });
  } catch (error) {
    console.error("Contact enquiry error:", error);
    res.status(500).json({
      error: "Unable to submit your message right now. Please try again later.",
    });
  }
});

export default router;
