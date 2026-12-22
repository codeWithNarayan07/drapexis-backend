# Drapexis Backend API

The backend service for **Drapexis**, a full-stack 3D e-commerce, fashion, and reselling marketplace. Built with Node.js, Express, TypeScript, PostgreSQL (Neon), and Prisma ORM, it powers four role-scoped portals (**Customer**, **Seller**, **Reseller**, and **Admin**) with strict Role-Based Access Control (RBAC), `?ref=` reseller attribution, automated inventory management, and Razorpay Test Mode payment verification.

---

## Tech Stack

| Layer                         | Technology                                                                  |
| :---------------------------- | :-------------------------------------------------------------------------- |
| **Runtime & Framework**       | Node.js, Express.js, TypeScript                                             |
| **Database & ORM**            | PostgreSQL (Neon), Prisma ORM                                               |
| **Authentication & Security** | JWT (`Bearer` tokens), Role-Based Access Control (RBAC)                     |
| **Payments**                  | Razorpay (Test Mode with HMAC-SHA256 verification) & Cash on Delivery (COD) |
| **Deployment Target**         | SunlightHost (Node.js + PM2)                                                |

---

## Core Features

### 1. Authentication & Role-Based Access Control (RBAC)

- Role-scoped registration and login for `CUSTOMER`, `SELLER`, `RESELLER`, and `ADMIN`.
- Protected API middleware enforcing strict role boundaries (`403 Forbidden` on unauthorized cross-portal requests).
- Partner onboarding flow where Seller and Reseller accounts await Admin approval before accessing partner capabilities.

### 2. Seller & Admin Product Approval Workflow

- Sellers submit new products with pricing, discounts, variants (sizes/colours), stock counts, and media URLs (`PENDING` status).
- Admins review pending listings and approve or reject them.
- Approved products automatically publish to the public storefront catalogue.

### 3. Reseller Attribution & Commission Tracking

- Resellers browse the approved catalogue, set custom margins, and generate unique shareable links (`?ref=DRP-XXXXXX`).
- When a customer purchases through a reseller link, the order is automatically attributed to that reseller.
- Reseller dashboards update in real time with shared product counts, total sales, attributed orders, and estimated commissions.

### 4. Cart, Checkout & Order Lifecycle

- **Shipping Preview (`POST /api/orders/preview`):** Calculates delivery fees prior to checkout (`₹49` for orders under `₹999`; free delivery for `₹999+`).
- **Payments:** Supports both Cash on Delivery (COD) and Razorpay Test Mode (`RAZORPAY_TEST`) with server-side HMAC-SHA256 signature verification.
- **Inventory & Fulfillment:** Automatically decrements product stock on order placement and syncs Seller status updates (`PENDING` → `CONFIRMED` → `PACKED` → `SHIPPED` → `OUT_FOR_DELIVERY` → `DELIVERED`) directly to Customer order history.
- **Cancellation & Stock Restoration (`POST /api/orders/:id/cancel`):** Allows customers to cancel eligible (`PENDING` / `CONFIRMED`) orders while blocking cancellation on shipped orders, automatically restoring cancelled quantities back to product stock.

---

## Prerequisites

- **Node.js** `v18+` (LTS recommended)
- **npm** `v9+`
- **PostgreSQL** database (local or Neon cloud instance)
- **Razorpay** test account keys (for `RAZORPAY_TEST` mode)

---

## Local Setup

1. **Clone the repository**

   ```bash
   git clone [https://github.com/](https://github.com/)<your-username>/drapexis-backend.git
   cd drapexis-backend
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Configure environment variables**
   Copy `.env.example` to `.env` and update the values with your local/sandbox credentials:

   ```bash
   cp .env.example .env
   ```

4. **Generate Prisma client & apply migrations**

   ```bash
   npx prisma generate
   npx prisma migrate deploy
   ```

5. **Start the development server**
   ```bash
   npm run dev
   ```
   The API server will start at `http://localhost:5000/api`.

---

## Environment Variables

| Variable              | Description                                                       | Example                                          |
| :-------------------- | :---------------------------------------------------------------- | :----------------------------------------------- |
| `PORT`                | Port the Express server listens on                                | `5000`                                           |
| `NODE_ENV`            | Runtime environment (`development` / `production`)                | `development`                                    |
| `FRONTEND_URL`        | Allowed CORS origin for the Next.js frontend                      | `http://localhost:3000`                          |
| `DATABASE_URL`        | PostgreSQL connection string (Neon / local)                       | `postgresql://user:pass@host/db?sslmode=require` |
| `JWT_SECRET`          | Secret key used to sign and verify JWT tokens                     | `your-strong-random-secret`                      |
| `JWT_EXPIRES_IN`      | Token expiration duration                                         | `7d`                                             |
| `PAYMENT_MODE`        | Active payment mode (`RAZORPAY_TEST`, `SANDBOX_MOCK`, `DISABLED`) | `RAZORPAY_TEST`                                  |
| `RAZORPAY_KEY_ID`     | Razorpay Test Key ID                                              | `rzp_test_xxxxxxxxxxxxxx`                        |
| `RAZORPAY_KEY_SECRET` | Razorpay Test Key Secret (used for HMAC verification)             | `your_razorpay_test_secret`                      |

---

## API Reference Overview

All endpoints are prefixed with `/api`. Protected routes require `Authorization: Bearer <token>`.

### Authentication & Storefront (Public)

- `POST /api/auth/register` — Register a new Customer, Seller, or Reseller
- `POST /api/auth/login` — Authenticate and receive a JWT token
- `GET /api/categories` — List all storefront categories
- `GET /api/categories/:slug` — Get category details and banner metadata
- `GET /api/products` — Browse, search, filter, and sort approved products
- `GET /api/products/:slug` — Get product details and related items

### Customer Portal (`CUSTOMER`)

- `GET /api/customer/profile` & `PUT /api/customer/profile` — View and update profile
- `POST /api/customer/addresses` & `DELETE /api/customer/addresses/:id` — Manage saved shipping addresses
- `GET /api/cart`, `POST /api/cart/add`, `PUT /api/cart/item/:id`, `DELETE /api/cart/item/:id` — Shopping bag operations
- `GET /api/wishlist`, `POST /api/wishlist`, `DELETE /api/wishlist/:productId` — Wishlist management
- `GET /api/orders/payment/mode` — Check active payment mode (`RAZORPAY_TEST` / `SANDBOX_MOCK` / `DISABLED`)
- `POST /api/orders/preview` — Preview subtotal, shipping fee, and grand total
- `POST /api/orders` & `GET /api/orders` — Place orders (with optional `resellerCode`) and view order history
- `POST /api/orders/:id/cancel` — Cancel eligible (`PENDING` / `CONFIRMED`) orders and restore stock

### Seller Portal (`SELLER`)

- `GET /api/seller/dashboard` — Seller overview metrics, listings, and orders
- `POST /api/seller/products` — Submit a new product for Admin approval
- `PUT /api/seller/products/:id` — Update selling price, stock, or active status
- `PATCH /api/seller/orders/:id/status` — Update fulfillment status (`PACKED`, `SHIPPED`, etc.)

### Reseller Portal (`RESELLER`)

- `GET /api/reseller/dashboard` — Shared listings, sales summary, attributed orders, and estimated commissions
- `POST /api/reseller/listings` — Create a custom-margin resell listing and generate a `?ref=` link

### Admin Portal (`ADMIN`)

- `GET /api/admin/dashboard` — Platform-wide stats and approval queues
- `PATCH /api/admin/products/:id/approve` — Approve or reject Seller product submissions
- `GET /api/admin/orders` — View and manage all platform orders

---

## Verified End-to-End QA Flows

All core MVP workflows have been validated end-to-end against the Next.js frontend:

1. **System Health & Payment Mode:** Verified API connectivity and active `RAZORPAY_TEST` configuration.
2. **Seller → Admin → Storefront:** Verified product submission, Admin approval, and immediate storefront visibility.
3. **Reseller Attribution & Razorpay Checkout:** Verified `?ref=` link tracking, Razorpay Test Mode payment confirmation, and real-time Reseller sales/commission sync.
4. **Order Status Synchronization:** Verified automatic stock decrement on checkout, Seller status updates (`SHIPPED`), and live Customer order tracking.
5. **Cancellation & Stock Restoration:** Verified cancellation lockout on `SHIPPED` orders and automatic stock restoration on `PENDING` / `CONFIRMED` cancellations.
6. **RBAC Security Lockout:** Verified `403 Forbidden` responses on cross-role API requests and automatic frontend route protection.

---

## Production Deployment (SunlightHost / PM2)

1. Provision environment variables on the host with production `DATABASE_URL`, `FRONTEND_URL`, and rotated `JWT_SECRET` / Razorpay keys.
2. Build the TypeScript project and run migrations:
   ```bash
   npm ci
   npx prisma generate
   npx prisma migrate deploy
   npm run build
   ```
3. Start and persist the server with PM2:
   ```bash
   pm2 start dist/server.js --name drapexis-backend
   pm2 save
   ```
