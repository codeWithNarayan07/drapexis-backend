import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma.js";

async function main() {
  // 1. Seed the 8 required categories
  const categories = [
    { name: "Men's Fashion", slug: "mens-fashion", sortOrder: 1 },
    { name: "Women's Fashion", slug: "womens-fashion", sortOrder: 2 },
    { name: "Kids Fashion", slug: "kids-fashion", sortOrder: 3 },
    { name: "Girls' Fashion", slug: "girls-fashion", sortOrder: 4 },
    { name: "Electronics", slug: "electronics", sortOrder: 5 },
    { name: "Home & Kitchen", slug: "home-kitchen", sortOrder: 6 },
    {
      name: "Beauty & Personal Care",
      slug: "beauty-personal-care",
      sortOrder: 7,
    },
    {
      name: "Footwear & Accessories",
      slug: "footwear-accessories",
      sortOrder: 8,
    },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat,
    });
  }

  // 2. Seed default Admin account
  const adminPasswordHash = await bcrypt.hash("Admin@123", 10);
  await prisma.user.upsert({
    where: { email: "admin@drapexis.com" },
    update: {},
    create: {
      name: "Drapexis Admin",
      email: "admin@drapexis.com",
      phone: "9999999999",
      passwordHash: adminPasswordHash,
      role: "ADMIN",
    },
  });

  console.log(
    "✅ Seeded 8 categories and Admin account (admin@drapexis.com / Admin@123)",
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
