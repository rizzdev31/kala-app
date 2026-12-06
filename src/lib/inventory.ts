import {
  AssetCategory,
  AssetCondition,
  OrderStatus,
  PaymentStatus,
  Prisma,
  PrismaClient,
} from "@prisma/client";

type DbClient = PrismaClient | Prisma.TransactionClient;

const PENDING_TIMEOUT_MS = 30 * 60 * 1000;

export interface ProductWithRules {
  id: string;
  slug: string;
  name: string;
  type: "BUNDLE" | "SINGLE";
  pricePerDay: number;
  description: string | null;
  isActive: boolean;
  bundleRules: Array<{
    category: AssetCategory;
    quantity: number;
  }>;
}

export interface ProductAvailabilityItem extends ProductWithRules {
  maxAvailable: number;
  isAvailable: boolean;
  unavailableReason: string | null;
}

export async function getAvailablePhysicalAssets(
  db: DbClient,
  startDate: Date,
  endDate: Date
) {
  const cutoff = new Date(Date.now() - PENDING_TIMEOUT_MS);

  // Conflict condition: StartA < EndB && EndA > StartB
  // Blocking statuses:
  // - CONFIRMED or ACTIVE
  // - PENDING that is waiting verification (proof uploaded) or created within 30 min window
  const overlappingOrders = await db.order.findMany({
    where: {
      startDate: { lt: endDate },
      endDate: { gt: startDate },
      OR: [
        { orderStatus: { in: [OrderStatus.CONFIRMED, OrderStatus.ACTIVE] } },
        {
          orderStatus: OrderStatus.PENDING,
          OR: [
            { paymentStatus: PaymentStatus.WAITING_VERIFICATION },
            { createdAt: { gte: cutoff } },
          ],
        },
      ],
    },
    select: {
      allocations: {
        select: { physicalAssetId: true },
      },
    },
  });

  const bookedAssetIds = new Set<string>();
  for (const order of overlappingOrders) {
    for (const alloc of order.allocations) {
      bookedAssetIds.add(alloc.physicalAssetId);
    }
  }

  const readyAssets = await db.physicalAsset.findMany({
    where: { condition: AssetCondition.READY },
    orderBy: { assetCode: "asc" },
  });

  const availableAssets = readyAssets.filter(
    (asset) => !bookedAssetIds.has(asset.id)
  );

  const maintenanceCountByCategory: Partial<Record<AssetCategory, number>> = {};
  const allAssets = await db.physicalAsset.findMany({
    select: { category: true, condition: true },
  });
  for (const a of allAssets) {
    if (a.condition !== AssetCondition.READY) {
      maintenanceCountByCategory[a.category] =
        (maintenanceCountByCategory[a.category] ?? 0) + 1;
    }
  }

  return {
    availableAssets,
    bookedAssetIds,
    maintenanceCountByCategory,
  };
}

export function evaluateProductAvailability(
  products: ProductWithRules[],
  availableAssets: Array<{ id: string; category: AssetCategory }>,
  maintenanceCountByCategory: Partial<Record<AssetCategory, number>>
): ProductAvailabilityItem[] {
  const countsByCategory = new Map<AssetCategory, number>();
  for (const asset of availableAssets) {
    countsByCategory.set(
      asset.category,
      (countsByCategory.get(asset.category) ?? 0) + 1
    );
  }

  return products.map((product) => {
    if (product.bundleRules.length === 0) {
      return {
        ...product,
        maxAvailable: 0,
        isAvailable: false,
        unavailableReason: "Aturan stok belum dikonfigurasi",
      };
    }

    let maxAvailable = Number.POSITIVE_INFINITY;
    let limitingCategory: AssetCategory | null = null;

    for (const rule of product.bundleRules) {
      const availableCount = countsByCategory.get(rule.category) ?? 0;
      const possible = Math.floor(availableCount / rule.quantity);
      if (possible < maxAvailable) {
        maxAvailable = possible;
        limitingCategory = rule.category;
      }
    }

    const safeMax = Number.isFinite(maxAvailable) ? maxAvailable : 0;
    const isAvailable = safeMax > 0;

    let unavailableReason: string | null = null;
    if (!isAvailable) {
      const inMaintenance =
        limitingCategory && (maintenanceCountByCategory[limitingCategory] ?? 0) > 0;
      if (product.type === "BUNDLE") {
        unavailableReason = inMaintenance
          ? "Tidak Tersedia / Komponen Sedang Dicuci"
          : "Tidak Tersedia / Komponen Habis";
      } else {
        unavailableReason = inMaintenance
          ? "Sedang Maintenance / Dicuci"
          : "Stok Habis pada Tanggal Ini";
      }
    }

    return {
      ...product,
      maxAvailable: safeMax,
      isAvailable,
      unavailableReason,
    };
  });
}

export function allocatePhysicalAssetsForOrder(
  availableAssets: Array<{ id: string; category: AssetCategory; assetCode: string }>,
  requestedItems: Array<{
    product: ProductWithRules;
    quantity: number;
  }>
): { ok: true; allocatedIds: string[] } | { ok: false; message: string } {
  const poolByCategory = new Map<AssetCategory, string[]>();
  for (const asset of availableAssets) {
    const list = poolByCategory.get(asset.category) ?? [];
    list.push(asset.id);
    poolByCategory.set(asset.category, list);
  }

  const allocatedIds: string[] = [];

  for (const item of requestedItems) {
    for (let q = 0; q < item.quantity; q++) {
      for (const rule of item.product.bundleRules) {
        const pool = poolByCategory.get(rule.category) ?? [];
        if (pool.length < rule.quantity) {
          return {
            ok: false,
            message: `Stok fisik untuk ${item.product.name} tidak mencukupi pada tanggal tersebut.`,
          };
        }
        for (let i = 0; i < rule.quantity; i++) {
          const picked = pool.shift();
          if (picked) allocatedIds.push(picked);
        }
        poolByCategory.set(rule.category, pool);
      }
    }
  }

  return { ok: true, allocatedIds };
}

export function generateOrderId(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Jakarta",
  })
    .format(now)
    .replace(/-/g, "");

  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `KALA-${parts}-${randomDigits}`;
}
