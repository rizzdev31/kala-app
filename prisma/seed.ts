import {
  AssetCategory,
  AssetCondition,
  PrismaClient,
  ProductType,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const physicalAssets = [
    {
      assetCode: "CARRIER-EIGER-01",
      name: "Ransel Eiger Rhinos 65 Liter #1",
      category: AssetCategory.CARRIER_EIGER,
      condition: AssetCondition.READY,
    },
    {
      assetCode: "CARRIER-EIGER-02",
      name: "Ransel Eiger Rhinos 65 Liter #2",
      category: AssetCategory.CARRIER_EIGER,
      condition: AssetCondition.READY,
    },
    {
      assetCode: "CARRIER-CONS-01",
      name: "Ransel Consina Series (50-60L)",
      category: AssetCategory.CARRIER_CONSINA,
      condition: AssetCondition.READY,
    },
    {
      assetCode: "SB-POLAR-01",
      name: "Sleeping Bag Polar (Wangi & Steril)",
      category: AssetCategory.SLEEPING_BAG,
      condition: AssetCondition.READY,
    },
    {
      assetCode: "MATRAS-01",
      name: "Matras Spon/Foil #1",
      category: AssetCategory.MATRAS,
      condition: AssetCondition.READY,
    },
    {
      assetCode: "MATRAS-02",
      name: "Matras Spon/Foil #2",
      category: AssetCategory.MATRAS,
      condition: AssetCondition.READY,
    },
    {
      assetCode: "MATRAS-03",
      name: "Matras Spon/Foil #3",
      category: AssetCategory.MATRAS,
      condition: AssetCondition.READY,
    },
    {
      assetCode: "CHAIR-01",
      name: "Kursi Lipat Outdoor (Camcer)",
      category: AssetCategory.KURSI_LIPAT,
      condition: AssetCondition.READY,
    },
  ];

  for (const asset of physicalAssets) {
    await prisma.physicalAsset.upsert({
      where: { assetCode: asset.assetCode },
      update: {
        name: asset.name,
        category: asset.category,
      },
      create: asset,
    });
  }

  const products = [
    {
      slug: "paket-solo-mandiri",
      name: "Paket Solo Mandiri",
      type: ProductType.BUNDLE,
      pricePerDay: 25000,
      description: "1x Carrier Eiger 65L + 1x Sleeping Bag Polar + 1x Matras",
      rules: [
        { category: AssetCategory.CARRIER_EIGER, quantity: 1 },
        { category: AssetCategory.SLEEPING_BAG, quantity: 1 },
        { category: AssetCategory.MATRAS, quantity: 1 },
      ],
    },
    {
      slug: "paket-berdua-angkut",
      name: "Paket Berdua Angkut",
      type: ProductType.BUNDLE,
      pricePerDay: 45000,
      description: "2x Carrier Eiger 65L + 2x Matras Spon/Foil",
      rules: [
        { category: AssetCategory.CARRIER_EIGER, quantity: 2 },
        { category: AssetCategory.MATRAS, quantity: 2 },
      ],
    },
    {
      slug: "paket-kala-bertiga",
      name: "Paket Kala Bertiga",
      type: ProductType.BUNDLE,
      pricePerDay: 65000,
      description: "2x Carrier Eiger 65L + 1x Carrier Consina 50-60L + 3x Matras",
      rules: [
        { category: AssetCategory.CARRIER_EIGER, quantity: 2 },
        { category: AssetCategory.CARRIER_CONSINA, quantity: 1 },
        { category: AssetCategory.MATRAS, quantity: 3 },
      ],
    },
    {
      slug: "carrier-eiger-65l",
      name: "Carrier Eiger Rhinos 65L",
      type: ProductType.SINGLE,
      pricePerDay: 25000,
      description: "Ransel gunung kapasitas 65 liter, frame kokoh untuk pendakian multi-hari",
      rules: [{ category: AssetCategory.CARRIER_EIGER, quantity: 1 }],
    },
    {
      slug: "carrier-consina-50-60l",
      name: "Carrier Consina 50-60L",
      type: ProductType.SINGLE,
      pricePerDay: 20000,
      description: "Ransel gunung ringkas kapasitas 50-60 liter",
      rules: [{ category: AssetCategory.CARRIER_CONSINA, quantity: 1 }],
    },
    {
      slug: "sleeping-bag-polar",
      name: "Sleeping Bag Higienis",
      type: ProductType.SINGLE,
      pricePerDay: 10000,
      description: "Lapisan dalam polar hangat, dicuci dan disterilisasi oleh tim kala.id setiap selesai sewa",
      rules: [{ category: AssetCategory.SLEEPING_BAG, quantity: 1 }],
    },
    {
      slug: "matras-spon-foil",
      name: "Matras Spon / Foil",
      type: ProductType.SINGLE,
      pricePerDay: 5000,
      description: "Alas tidur ringan anti-lembab untuk tenda atau bivak",
      rules: [{ category: AssetCategory.MATRAS, quantity: 1 }],
    },
    {
      slug: "kursi-lipat-outdoor",
      name: "Kursi Lipat Outdoor",
      type: ProductType.SINGLE,
      pricePerDay: 10000,
      description: "Kursi lipat ringkas dan stabil untuk area camp",
      rules: [{ category: AssetCategory.KURSI_LIPAT, quantity: 1 }],
    },
  ];

  for (const item of products) {
    const existing = await prisma.product.findUnique({
      where: { slug: item.slug },
    });

    if (existing) {
      await prisma.product.update({
        where: { id: existing.id },
        data: {
          name: item.name,
          type: item.type,
          pricePerDay: item.pricePerDay,
          description: item.description,
        },
      });
      await prisma.productBundleRule.deleteMany({
        where: { productId: existing.id },
      });
      await prisma.productBundleRule.createMany({
        data: item.rules.map((r) => ({
          productId: existing.id,
          category: r.category,
          quantity: r.quantity,
        })),
      });
    } else {
      await prisma.product.create({
        data: {
          slug: item.slug,
          name: item.name,
          type: item.type,
          pricePerDay: item.pricePerDay,
          description: item.description,
          isActive: true,
          bundleRules: {
            create: item.rules,
          },
        },
      });
    }
  }

  const adminUsername = process.env.ADMIN_SEED_USERNAME || "admin";
  const adminPassword = process.env.ADMIN_SEED_PASSWORD || "KalaAdmin2026!";
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.adminUser.upsert({
    where: { username: adminUsername },
    update: {
      name: "Admin Operasional kala.id",
    },
    create: {
      username: adminUsername,
      password: passwordHash,
      name: "Admin Operasional kala.id",
      role: "ADMIN",
    },
  });

  console.log("Seeded 8 physical assets, 8 products, and admin user:", adminUsername);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
