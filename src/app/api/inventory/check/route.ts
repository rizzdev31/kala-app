import { NextRequest, NextResponse } from "next/server";
import { AssetCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { computeDurationDays } from "@/lib/format";
import {
  evaluateProductAvailability,
  getAvailablePhysicalAssets,
} from "@/lib/inventory";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const startParam = searchParams.get("start");
    const endParam = searchParams.get("end");

    const now = new Date();
    const startDate = startParam ? new Date(startParam) : now;
    const endDate = endParam
      ? new Date(endParam)
      : new Date(startDate.getTime() + 24 * 60 * 60 * 1000);

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime())
    ) {
      return NextResponse.json(
        { error: "Format tanggal dan jam tidak valid." },
        { status: 400 }
      );
    }

    if (endDate <= startDate) {
      return NextResponse.json(
        {
          error:
            "Waktu pengembalian harus lebih akhir dari waktu pengambilan.",
        },
        { status: 400 }
      );
    }

    const durationDays = computeDurationDays(startDate, endDate);

    const [products, availabilityData] = await Promise.all([
      prisma.product.findMany({
        where: { isActive: true },
        include: {
          bundleRules: {
            select: { category: true, quantity: true },
          },
        },
        orderBy: [{ type: "asc" }, { pricePerDay: "asc" }],
      }),
      getAvailablePhysicalAssets(prisma, startDate, endDate),
    ]);

    const normalizedProducts = products.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      type: p.type,
      pricePerDay: Number(p.pricePerDay),
      description: p.description,
      isActive: p.isActive,
      bundleRules: p.bundleRules,
    }));

    const evaluated = evaluateProductAvailability(
      normalizedProducts,
      availabilityData.availableAssets,
      availabilityData.maintenanceCountByCategory
    );

    const categoryStock: Record<AssetCategory, number> = {
      CARRIER_EIGER: 0,
      CARRIER_CONSINA: 0,
      SLEEPING_BAG: 0,
      MATRAS: 0,
      KURSI_LIPAT: 0,
    };

    for (const asset of availabilityData.availableAssets) {
      categoryStock[asset.category] += 1;
    }

    return NextResponse.json({
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      durationDays,
      categoryStock,
      products: evaluated,
    });
  } catch (error) {
    console.error("GET /api/inventory/check failed:", error);
    return NextResponse.json(
      { error: "Gagal memeriksa ketersediaan stok. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
