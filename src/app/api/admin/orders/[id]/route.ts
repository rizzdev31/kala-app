import { NextRequest, NextResponse } from "next/server";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const patchOrderSchema = z.object({
  action: z.enum(["VERIFY", "REJECT", "CHECKOUT", "SETTLE", "CHECKIN", "CANCEL"]),
  notes: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchOrderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Aksi pesanan tidak valid." },
        { status: 400 }
      );
    }

    const { action, notes } = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({
        where: { id },
        include: { allocations: true },
      });

      if (!existing) {
        throw new Error("ORDER_NOT_FOUND");
      }

      if (action === "VERIFY") {
        if (existing.orderStatus !== OrderStatus.PENDING) {
          throw new Error("INVALID_TRANSITION:Hanya pesanan menunggu verifikasi yang dapat diterima.");
        }
        return tx.order.update({
          where: { id },
          data: {
            paymentStatus: PaymentStatus.VERIFIED,
            orderStatus: OrderStatus.CONFIRMED,
            amountSettled: existing.amountToPay,
            notes: notes ?? existing.notes,
          },
        });
      }

      if (action === "REJECT" || action === "CANCEL") {
        await tx.orderAllocation.deleteMany({ where: { orderId: id } });
        return tx.order.update({
          where: { id },
          data: {
            paymentStatus:
              action === "REJECT" ? PaymentStatus.REJECTED : existing.paymentStatus,
            orderStatus: OrderStatus.CANCELLED,
            notes: notes ?? existing.notes,
          },
        });
      }

      if (action === "CHECKOUT") {
        if (existing.orderStatus !== OrderStatus.CONFIRMED) {
          throw new Error("INVALID_TRANSITION:Pesanan harus berstatus Dikonfirmasi sebelum serah terima.");
        }
        return tx.order.update({
          where: { id },
          data: {
            orderStatus: OrderStatus.ACTIVE,
            notes: notes ?? existing.notes,
          },
        });
      }

      if (action === "SETTLE") {
        if (
          existing.orderStatus !== OrderStatus.CONFIRMED &&
          existing.orderStatus !== OrderStatus.ACTIVE
        ) {
          throw new Error("INVALID_TRANSITION:Pelunasan hanya berlaku untuk pesanan Dikonfirmasi atau Sedang Berjalan.");
        }
        return tx.order.update({
          where: { id },
          data: {
            paymentStatus: PaymentStatus.VERIFIED,
            amountSettled: existing.totalAmount,
            notes: notes ?? existing.notes,
          },
        });
      }

      if (action === "CHECKIN") {
        if (
          existing.orderStatus !== OrderStatus.ACTIVE &&
          existing.orderStatus !== OrderStatus.CONFIRMED
        ) {
          throw new Error("INVALID_TRANSITION:Hanya pesanan Sedang Berjalan atau Dikonfirmasi yang dapat diselesaikan.");
        }
        return tx.order.update({
          where: { id },
          data: {
            orderStatus: OrderStatus.COMPLETED,
            paymentStatus: PaymentStatus.VERIFIED,
            amountSettled: existing.totalAmount,
            notes: notes ?? existing.notes,
          },
        });
      }

      throw new Error("INVALID_ACTION");
    });

    return NextResponse.json({
      order: {
        ...updated,
        totalAmount: Number(updated.totalAmount),
        amountToPay: Number(updated.amountToPay),
        amountSettled: Number(updated.amountSettled),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "ORDER_NOT_FOUND") {
      return NextResponse.json(
        { error: "Pesanan tidak ditemukan." },
        { status: 404 }
      );
    }
    if (message.startsWith("INVALID_TRANSITION:")) {
      return NextResponse.json(
        { error: message.replace("INVALID_TRANSITION:", "") },
        { status: 409 }
      );
    }
    console.error("PATCH /api/admin/orders/[id] failed:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui status pesanan." },
      { status: 500 }
    );
  }
}
