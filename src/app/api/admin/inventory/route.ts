import { NextRequest, NextResponse } from "next/server";
import { AssetCondition } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const patchInventorySchema = z.discriminatedUnion("target", [
  z.object({
    target: z.literal("asset"),
    id: z.string().min(1),
    condition: z.nativeEnum(AssetCondition),
  }),
  z.object({
    target: z.literal("product"),
    id: z.string().min(1),
    pricePerDay: z.number().min(1000).max(5000000).optional(),
    isActive: z.boolean().optional(),
  }),
]);

export async function GET() {
  try {
    const [assets, products] = await Promise.all([
      prisma.physicalAsset.findMany({
        orderBy: { assetCode: "asc" },
      }),
      prisma.product.findMany({
        include: {
          bundleRules: {
            select: { category: true, quantity: true },
          },
        },
        orderBy: [{ type: "asc" }, { pricePerDay: "asc" }],
      }),
    ]);

    return NextResponse.json({
      assets,
      products: products.map((p) => ({
        ...p,
        pricePerDay: Number(p.pricePerDay),
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/inventory failed:", error);
    return NextResponse.json(
      { error: "Gagal memuat inventaris dan katalog." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = patchInventorySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data pembaruan inventaris tidak valid." },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    if (payload.target === "asset") {
      const asset = await prisma.physicalAsset.update({
        where: { id: payload.id },
        data: { condition: payload.condition },
      });
      return NextResponse.json({ asset });
    }

    const updateData: { pricePerDay?: number; isActive?: boolean } = {};
    if (typeof payload.pricePerDay === "number") {
      updateData.pricePerDay = payload.pricePerDay;
    }
    if (typeof payload.isActive === "boolean") {
      updateData.isActive = payload.isActive;
    }

    const product = await prisma.product.update({
      where: { id: payload.id },
      data: updateData,
    });

    return NextResponse.json({
      product: {
        ...product,
        pricePerDay: Number(product.pricePerDay),
      },
    });
  } catch (error) {
    console.error("PATCH /api/admin/inventory failed:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui data inventaris." },
      { status: 500 }
    );
  }
}
