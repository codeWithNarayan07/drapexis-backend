import "dotenv/config";
import { prisma } from "../src/lib/prisma.js";

async function main() {
  const categories = await prisma.category.findMany();
  const catMap = Object.fromEntries(categories.map((c) => [c.slug, c.id]));

  // 1. Seed Homepage Banners
  const banners = [
    {
      title: "Next-Gen 3D Fashion Drop",
      subtitle: "Explore interactive 360° styles with up to 40% off.",
      badgeText: "NEW SEASON",
      imageUrl:
        "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200",
      linkUrl: "/category/mens-fashion",
      type: "HERO",
      sortOrder: 1,
    },
    {
      title: "Festive Mega Sale",
      subtitle: "Flat 30% off on Electronics & Footwear.",
      badgeText: "LIMITED OFFER",
      imageUrl:
        "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1200",
      linkUrl: "/category/electronics",
      type: "PROMO",
      sortOrder: 2,
    },
  ];

  const existingBanners = await prisma.banner.count();
  if (existingBanners === 0) {
    await prisma.banner.createMany({ data: banners });
  }

  // 2. Seed Sample Products across all 8 categories
  const products = [
    {
      name: "Urban Oversized Streetwear Hoodie",
      slug: "urban-oversized-streetwear-hoodie",
      categoryId: catMap["mens-fashion"],
      description:
        "Heavyweight 400GSM cotton oversized hoodie with structured drop shoulders.",
      specifications: "100% Combed Cotton | Machine Wash | Fit: Oversized",
      originalPrice: 2499,
      sellingPrice: 1499,
      discountPercent: 40,
      images: [
        "https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800",
      ],
      sizes: ["S", "M", "L", "XL"],
      colors: ["Black", "Charcoal", "Olive"],
      stock: 45,
      rating: 4.8,
      isFeatured: true,
      isTrending: true,
      isBestSeller: true,
    },
    {
      name: "Silk Blend Evening Midi Dress",
      slug: "silk-blend-evening-midi-dress",
      categoryId: catMap["womens-fashion"],
      description:
        "Flowy satin-finish midi dress designed for modern evening wear.",
      specifications: "Silk Blend | Dry Clean Recommended | Fit: Regular",
      originalPrice: 3999,
      sellingPrice: 2599,
      discountPercent: 35,
      images: [
        "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=800",
      ],
      sizes: ["XS", "S", "M", "L"],
      colors: ["Emerald", "Champagne", "Ruby"],
      stock: 30,
      rating: 4.9,
      isFeatured: true,
      isNewArrival: true,
    },
    {
      name: "Kids Denim Adventure Jacket",
      slug: "kids-denim-adventure-jacket",
      categoryId: catMap["kids-fashion"],
      description:
        "Soft-washed stretch denim jacket built for everyday comfort.",
      specifications: "98% Cotton, 2% Elastane | Age: 4-10 Years",
      originalPrice: 1599,
      sellingPrice: 999,
      discountPercent: 38,
      images: [
        "https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?w=800",
      ],
      sizes: ["4-5Y", "6-7Y", "8-9Y"],
      colors: ["Indigo", "Light Blue"],
      stock: 25,
      rating: 4.6,
      isNewArrival: true,
    },
    {
      name: "Girls Floral Twirl Party Dress",
      slug: "girls-floral-twirl-party-dress",
      categoryId: catMap["girls-fashion"],
      description: "Breathable cotton-lined floral dress with pleated flare.",
      specifications: "100% Cotton Lining | Gentle Wash",
      originalPrice: 1899,
      sellingPrice: 1299,
      discountPercent: 32,
      images: [
        "https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?w=800",
      ],
      sizes: ["4-5Y", "6-7Y", "8-9Y", "10-11Y"],
      colors: ["Blush Pink", "Lavender"],
      stock: 20,
      rating: 4.7,
      isTrending: true,
    },
    {
      name: "AeroPods Pro ANC Wireless Headphones",
      slug: "aeropods-pro-anc-headphones",
      categoryId: catMap["electronics"],
      description:
        "Active noise cancellation with 40-hour battery life and spatial audio.",
      specifications: "Bluetooth 5.3 | USB-C Fast Charge | 40h Playback",
      originalPrice: 6999,
      sellingPrice: 4499,
      discountPercent: 36,
      images: [
        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800",
      ],
      sizes: ["One Size"],
      colors: ["Matte Black", "Silver"],
      stock: 60,
      rating: 4.8,
      isFeatured: true,
      isBestSeller: true,
    },
    {
      name: "Minimalist Ceramic Pour-Over Coffee Set",
      slug: "ceramic-pour-over-coffee-set",
      categoryId: catMap["home-kitchen"],
      description:
        "Handcrafted matte ceramic dripper and carafe for artisanal brewing.",
      specifications: "600ml Capacity | Dishwasher Safe | Stoneware",
      originalPrice: 2199,
      sellingPrice: 1499,
      discountPercent: 32,
      images: [
        "https://images.unsplash.com/photo-1517256064527-09c73fc73e38?w=800",
      ],
      sizes: ["600ml"],
      colors: ["Sand", "Matte Black"],
      stock: 35,
      rating: 4.7,
      isNewArrival: true,
    },
    {
      name: "HydraGlow Vitamin C + Hyaluronic Serum",
      slug: "hydraglow-vitamin-c-serum",
      categoryId: catMap["beauty-personal-care"],
      description:
        "Lightweight daily brightening serum for hydrated, even-toned skin.",
      specifications: "30ml | Paraben-Free | Dermatologically Tested",
      originalPrice: 1299,
      sellingPrice: 849,
      discountPercent: 35,
      images: [
        "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800",
      ],
      sizes: ["30ml", "50ml"],
      colors: ["Standard"],
      stock: 80,
      rating: 4.6,
      isTrending: true,
      isBestSeller: true,
    },
    {
      name: "Velocity Knit Running Sneakers",
      slug: "velocity-knit-running-sneakers",
      categoryId: catMap["footwear-accessories"],
      description:
        "Ultra-light breathable knit sneakers with responsive cushioned sole.",
      specifications: "Mesh Upper | EVA Foam Sole | Weight: 240g",
      originalPrice: 4999,
      sellingPrice: 2999,
      discountPercent: 40,
      images: [
        "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800",
      ],
      sizes: ["UK 7", "UK 8", "UK 9", "UK 10"],
      colors: ["Crimson Red", "Triple Black", "White"],
      stock: 50,
      rating: 4.9,
      isFeatured: true,
      isTrending: true,
      isBestSeller: true,
    },
  ];

  for (const prod of products) {
    await prisma.product.upsert({
      where: { slug: prod.slug },
      update: {},
      create: prod,
    });
  }

  console.log("✅ Seeded homepage banners and 8 sample products");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
