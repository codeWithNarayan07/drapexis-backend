import nodemailer, { type Transporter } from "nodemailer";

export interface ContactEmailPayload {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  createdAt: Date;
}

let cachedTransporter: Transporter | null = null;
let cachedKey = "";

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    secureEnv === "true" ? true : secureEnv === "false" ? false : port === 465;
  const from = process.env.SMTP_FROM?.trim() || user;
  const to = process.env.SUPPORT_EMAIL?.trim() || "ormo@inforasoftwares.com";

  if (!host || !user || !pass || !from || Number.isNaN(port)) {
    return null;
  }

  return { host, port, secure, user, pass, from, to };
}

function getClient() {
  const config = getSmtpConfig();
  if (!config) return null;

  const key = `${config.host}:${config.port}:${config.secure}:${config.user}`;
  if (!cachedTransporter || cachedKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.user,
        pass: config.pass,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    cachedKey = key;
  }

  return { transporter: cachedTransporter, from: config.from, to: config.to };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export async function sendContactEnquiryEmail(
  enquiry: ContactEmailPayload,
): Promise<{ sent: boolean; skipped?: boolean }> {
  const client = getClient();
  if (!client) {
    console.warn(
      "SMTP is not configured yet; enquiry saved to DB without email forwarding.",
    );
    return { sent: false, skipped: true };
  }

  const safeName = sanitizeHeader(enquiry.name);
  const safeSubject = sanitizeHeader(enquiry.subject || "New Contact Enquiry");
  const submittedAt = enquiry.createdAt.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });

  const text = [
    "New ORMO Contact Enquiry",
    `Reference ID: ${enquiry.id}`,
    `Submitted: ${submittedAt} IST`,
    "",
    `Name: ${safeName}`,
    `Email: ${enquiry.email}`,
    `Phone: ${enquiry.phone || "Not provided"}`,
    `Subject: ${enquiry.subject || "General Enquiry"}`,
    "",
    "Message:",
    enquiry.message,
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; color: #1a140d; max-width: 600px; line-height: 1.5;">
      <h2 style="margin: 0 0 12px; color: #3d1e8a;">New ORMO Contact Enquiry</h2>
      <p style="margin: 0 0 16px; color: #555; font-size: 13px;">
        Reference ID: <strong>${escapeHtml(enquiry.id)}</strong> &middot; ${escapeHtml(submittedAt)} IST
      </p>
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
        <tr>
          <td style="padding: 6px 0; font-weight: bold; width: 90px;">Name:</td>
          <td style="padding: 6px 0;">${escapeHtml(enquiry.name)}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; font-weight: bold;">Email:</td>
          <td style="padding: 6px 0;"><a href="mailto:${escapeHtml(enquiry.email)}">${escapeHtml(enquiry.email)}</a></td>
        </tr>
        <tr>
          <td style="padding: 6px 0; font-weight: bold;">Phone:</td>
          <td style="padding: 6px 0;">${escapeHtml(enquiry.phone || "Not provided")}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; font-weight: bold;">Subject:</td>
          <td style="padding: 6px 0;">${escapeHtml(enquiry.subject || "General Enquiry")}</td>
        </tr>
      </table>
      <div style="padding: 12px 14px; background: #f8f5f0; border-left: 3px solid #f3c98b; white-space: pre-wrap;">${escapeHtml(enquiry.message)}</div>
      <p style="margin-top: 16px; font-size: 12px; color: #666;">
        Reply directly to this email to respond to ${escapeHtml(enquiry.name)}.
      </p>
    </div>
  `;

  await client.transporter.sendMail({
    from: client.from.includes("<")
      ? client.from
      : { name: "ORMO Support", address: client.from },
    to: client.to,
    replyTo: { name: safeName, address: enquiry.email },
    subject: `[ORMO Contact] ${safeSubject}`,
    text,
    html,
  });

  return { sent: true };
}
