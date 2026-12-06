import { NextRequest, NextResponse } from "next/server";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") || "ALL";
    const statusParam = searchParams.get("status") || "ALL";

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const where =
      scope === "INCOMING"
        ? {
            orderStatus: OrderStatus.PENDING,
            paymentStatus: {
              in: [PaymentStatus.WAITING_VERIFICATION, PaymentStatus.UNPAID],
            },
          }
        : statusParam !== "ALL" &&
            Object.values(OrderStatus).includes(statusParam as OrderStatus)
          ? { orderStatus: statusParam as OrderStatus }
          : {};

    const [orders, pendingTodayCount, pendingTotalCount, activeCount] =
      await Promise.all([
        prisma.order.findMany({
          where,
          include: {
            orderLines: {
              include: {
                product: { select: { id: true, name: true, slug: true } },
              },
            },
            allocations: {
              include: {
                physicalAsset: {
                  select: { id: true, assetCode: true, name: true },
                },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.order.count({
          where: {
            orderStatus: OrderStatus.PENDING,
            createdAt: { gte: startOfToday },
          },
        }),
        prisma.order.count({
          where: { orderStatus: OrderStatus.PENDING },
        }),
        prisma.order.count({
          where: { orderStatus: OrderStatus.ACTIVE },
        }),
      ]);

    const serialized = orders.map((order) => ({
      ...order,
      totalAmount: Number(order.totalAmount),
      amountToPay: Number(order.amountToPay),
      amountSettled: Number(order.amountSettled),
      orderLines: order.orderLines.map((line) => ({
        ...line,
        pricePerDay: Number(line.pricePerDay),
        subtotal: Number(line.subtotal),
      })),
    }));

    return NextResponse.json({
      orders: serialized,
      kpi: {
        pendingTodayCount,
        pendingTotalCount,
        activeCount,
      },
    });
  } catch (error) {
    console.error("GET /api/admin/orders failed:", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar pesanan." },
      { status: 500 }
    );
  }
}
