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

  const categoryMap = new Map<string, string>();
  for (const cat of categories) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat,
    });
    categoryMap.set(record.slug, record.id);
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

  // 3. Seed the 8 showcase products matching frontend public/showcase/*.png
  const showcaseProducts = [
    {
      name: "Wireless Headphones",
      slug: "wireless-headphones",
      categorySlug: "electronics",
      sellingPrice: 1999,
      originalPrice: 3999,
      file: "headphones",
      description:
        "Over-ear wireless headphones with balanced bass and plush cushioning.",
      sizes: ["One Size"],
      colors: ["Black/Gold"],
    },
    {
      name: "Sneakers",
      slug: "sneakers",
      categorySlug: "footwear-accessories",
      sellingPrice: 1499,
      originalPrice: 2999,
      file: "sneakers",
      description:
        "Lightweight everyday sneakers with cushioned soles and contrast accents.",
      sizes: ["UK 7", "UK 8", "UK 9", "UK 10"],
      colors: ["Ivory/Black"],
    },
    {
      name: "Cotton Shirt",
      slug: "cotton-shirt",
      categorySlug: "mens-fashion",
      sellingPrice: 799,
      originalPrice: 1499,
      file: "shirt",
      description:
        "Tailored breathable cotton button-down shirt for smart-casual wear.",
      sizes: ["S", "M", "L", "XL"],
      colors: ["Navy"],
    },
    {
      name: "Ruby Midi Dress",
      slug: "ruby-midi-dress",
      categorySlug: "womens-fashion",
      sellingPrice: 999,
      originalPrice: 1999,
      file: "dress",
      description: "Flowing midi dress with pleated flare and long sleeves.",
      sizes: ["XS", "S", "M", "L"],
      colors: ["Ruby Red"],
    },
    {
      name: "Kids Hoodie",
      slug: "kids-hoodie",
      categorySlug: "kids-fashion",
      sellingPrice: 599,
      originalPrice: 1299,
      file: "hoodie",
      description: "Soft fleece pullover hoodie designed for everyday comfort.",
      sizes: ["4-5Y", "6-7Y", "8-9Y", "10-11Y"],
      colors: ["Mustard"],
    },
    {
      name: "Lilac Dress",
      slug: "lilac-dress",
      categorySlug: "girls-fashion",
      sellingPrice: 899,
      originalPrice: 1499,
      file: "lilac",
      description: "Tulle party dress with floral applique and layered skirt.",
      sizes: ["4-5Y", "6-7Y", "8-9Y", "10-11Y"],
      colors: ["Lilac"],
    },
    {
      name: "Table Lamp",
      slug: "table-lamp",
      categorySlug: "home-kitchen",
      sellingPrice: 699,
      originalPrice: 1299,
      file: "lamp",
      description: "Brushed brass dome lamp with a polished marble base.",
      sizes: ["Standard"],
      colors: ["Brass/White"],
    },
    {
      name: "Repair Cream",
      slug: "repair-cream",
      categorySlug: "beauty-personal-care",
      sellingPrice: 899,
      originalPrice: 1499,
      file: "cream",
      description: "Rich daily barrier-repair moisturizing cream.",
      sizes: ["50ml"],
      colors: ["Neutral"],
    },
  ];

  const showcaseSlugs = showcaseProducts.map((p) => p.slug);

  for (const p of showcaseProducts) {
    const categoryId = categoryMap.get(p.categorySlug);
    if (!categoryId) {
      throw new Error(`Missing category for slug: ${p.categorySlug}`);
    }
    const discountPercent = Math.round(
      ((p.originalPrice - p.sellingPrice) / p.originalPrice) * 100,
    );
    const images = [`/showcase/${p.file}.png`];

    await prisma.product.upsert({
      where: { slug: p.slug },
      update: {
        name: p.name,
        categoryId,
        originalPrice: p.originalPrice,
        sellingPrice: p.sellingPrice,
        discountPercent,
        images,
        isFeatured: true,
        isNewArrival: true,
        isActive: true,
        approvalStatus: "APPROVED",
        stock: 50,
      },
      create: {
        name: p.name,
        slug: p.slug,
        categoryId,
        description: p.description,
        originalPrice: p.originalPrice,
        sellingPrice: p.sellingPrice,
        discountPercent,
        images,
        sizes: p.sizes,
        colors: p.colors,
        stock: 50,
        isFeatured: true,
        isNewArrival: true,
        approvalStatus: "APPROVED",
        isActive: true,
      },
    });
  }

  // 4. Hide older stock-photo products without breaking foreign keys
  const hidden = await prisma.product.updateMany({
    where: { slug: { notIn: showcaseSlugs } },
    data: { isActive: false },
  });

  console.log(
    `Seeded 8 categories, Admin account, and ${showcaseProducts.length} showcase products (deactivated ${hidden.count} older products).`,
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
