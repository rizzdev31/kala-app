import { NextRequest, NextResponse } from "next/server";
import { OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatShortDate, transitPointLabel } from "@/lib/format";

function csvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status") || "ALL";

    const where =
      statusParam !== "ALL" &&
      Object.values(OrderStatus).includes(statusParam as OrderStatus)
        ? { orderStatus: statusParam as OrderStatus }
        : {};

    const orders = await prisma.order.findMany({
      where,
      include: {
        orderLines: {
          include: { product: { select: { name: true } } },
        },
        allocations: {
          include: { physicalAsset: { select: { assetCode: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const header = [
      "ID Pesanan",
      "Tanggal Buat",
      "Nama Pemesan",
      "WhatsApp",
      "Alamat",
      "Tujuan",
      "Pengambilan / Antar",
      "Jaminan",
      "Mulai Sewa",
      "Selesai Sewa",
      "Durasi (Hari)",
      "Produk",
      "Aset Fisik",
      "Opsi Bayar",
      "Total Biaya",
      "Dibayar",
      "Status Bayar",
      "Status Pesanan",
    ]
      .map(csvCell)
      .join(",");

    const rows = orders.map((o) =>
      [
        o.id,
        formatShortDate(o.createdAt),
        o.customerName,
        o.customerPhone,
        o.customerAddress,
        o.destination,
        transitPointLabel(o.transitPoint),
        o.guaranteeType,
        formatShortDate(o.startDate),
        formatShortDate(o.endDate),
        o.durationDays,
        o.orderLines.map((l) => `${l.quantity}x ${l.product.name}`).join("; "),
        o.allocations.map((a) => a.physicalAsset.assetCode).join("; "),
        o.paymentChoice,
        Number(o.totalAmount),
        Number(o.amountSettled),
        o.paymentStatus,
        o.orderStatus,
      ]
        .map(csvCell)
        .join(",")
    );

    const csvContent = "\uFEFF" + [header, ...rows].join("\r\n");

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="transaksi-kala-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (error) {
    console.error("GET /api/admin/orders/export failed:", error);
    return NextResponse.json(
      { error: "Gagal mengekspor data CSV." },
      { status: 500 }
    );
  }
}
