import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  GuaranteeType,
  OrderStatus,
  PaymentChoice,
  PaymentStatus,
  TransitPoint,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  computeDurationDays,
  isDeliveryTimeAllowed,
  isValidIndonesianPhone,
} from "@/lib/format";
import {
  allocatePhysicalAssetsForOrder,
  generateOrderId,
  getAvailablePhysicalAssets,
} from "@/lib/inventory";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

const orderSchema = z.object({
  customerName: z.string().trim().min(2, "Nama lengkap wajib diisi."),
  customerPhone: z
    .string()
    .trim()
    .refine(isValidIndonesianPhone, "Nomor WhatsApp harus format Indonesia (contoh: 081234567890)."),
  customerAddress: z.string().trim().min(5, "Alamat domisili wajib diisi."),
  destination: z.string().trim().min(2, "Tujuan pendakian wajib diisi."),
  transitPoint: z.nativeEnum(TransitPoint),
  guaranteeType: z.nativeEnum(GuaranteeType),
  startDate: z.string().datetime({ offset: true }).or(z.string().min(10)),
  endDate: z.string().datetime({ offset: true }).or(z.string().min(10)),
  paymentChoice: z.nativeEnum(PaymentChoice),
  termsAccepted: z.literal(true, {
    errorMap: () => ({ message: "Anda wajib menyetujui SOP dan ketentuan sewa." }),
  }),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(10),
      })
    )
    .min(1, "Pilih minimal satu paket atau barang satuan."),
});

function detectImageExtension(buffer: Buffer): "jpg" | "png" | null {
  // JPEG magic: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "jpg";
  }
  // PNG magic: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }
  return null;
}

export async function POST(request: NextRequest) {
  let savedFilePath: string | null = null;

  try {
    const formData = await request.formData();
    const rawPayload = formData.get("payload");
    const proofFile = formData.get("paymentProof");

    if (typeof rawPayload !== "string") {
      return NextResponse.json(
        { error: "Data formulir tidak valid." },
        { status: 400 }
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawPayload);
    } catch {
      return NextResponse.json(
        { error: "Format payload pesanan tidak valid." },
        { status: 400 }
      );
    }

    const parsed = orderSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Validasi formulir gagal.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate <= startDate
    ) {
      return NextResponse.json(
        {
          error:
            "Jadwal pengambilan dan pengembalian tidak valid.",
        },
        { status: 400 }
      );
    }

    if (
      data.transitPoint === TransitPoint.DELIVERY_SIDOARJO &&
      !isDeliveryTimeAllowed(startDate)
    ) {
      return NextResponse.json(
        {
          error:
            "Jam pengantaran maksimal pukul 20.00 WIB (pukul 20.01 - 04.00 WIB hanya melayani pengembalian unit).",
        },
        { status: 400 }
      );
    }

    if (!(proofFile instanceof File) || proofFile.size === 0) {
      return NextResponse.json(
        { error: "Bukti transfer QRIS wajib diunggah (.jpg atau .png)." },
        { status: 400 }
      );
    }

    if (proofFile.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file bukti transfer maksimal 5MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await proofFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const ext = detectImageExtension(buffer);
    if (!ext) {
      return NextResponse.json(
        { error: "Format bukti transfer harus berupa gambar JPG atau PNG yang valid." },
        { status: 400 }
      );
    }

    const orderId = generateOrderId();
    const safeFilename = `${orderId.toLowerCase()}-${Date.now()}.${ext}`;
    const uploadDir = path.join(process.cwd(), "public", "uploads", "proofs");
    await mkdir(uploadDir, { recursive: true });
    savedFilePath = path.join(uploadDir, safeFilename);
    await writeFile(savedFilePath, buffer);

    const paymentProofUrl = `/api/uploads/proofs/${safeFilename}`;
    const durationDays = computeDurationDays(startDate, endDate);

    const createdOrder = await prisma.$transaction(async (tx) => {
      // Row-level lock on ready physical assets to serialize concurrent reservations
      await tx.$queryRaw`SELECT id FROM \`PhysicalAsset\` WHERE \`condition\` = 'READY' FOR UPDATE`;

      const productIds = data.items.map((item) => item.productId);
      const dbProducts = await tx.product.findMany({
        where: { id: { in: productIds }, isActive: true },
        include: {
          bundleRules: {
            select: { category: true, quantity: true },
          },
        },
      });

      const productMap = new Map(dbProducts.map((p) => [p.id, p]));
      const requestedLines: Array<{
        product: {
          id: string;
          slug: string;
          name: string;
          type: "BUNDLE" | "SINGLE";
          pricePerDay: number;
          description: string | null;
          isActive: boolean;
          bundleRules: Array<{
            category: "CARRIER_EIGER" | "CARRIER_CONSINA" | "SLEEPING_BAG" | "MATRAS" | "KURSI_LIPAT";
            quantity: number;
          }>;
        };
        quantity: number;
      }> = [];

      for (const reqItem of data.items) {
        const product = productMap.get(reqItem.productId);
        if (!product) {
          throw new Error("PRODUCT_NOT_FOUND");
        }
        requestedLines.push({
          product: {
            id: product.id,
            slug: product.slug,
            name: product.name,
            type: product.type,
            pricePerDay: Number(product.pricePerDay),
            description: product.description,
            isActive: product.isActive,
            bundleRules: product.bundleRules,
          },
          quantity: reqItem.quantity,
        });
      }

      const { availableAssets } = await getAvailablePhysicalAssets(
        tx,
        startDate,
        endDate
      );

      const allocation = allocatePhysicalAssetsForOrder(
        availableAssets,
        requestedLines
      );

      if (!allocation.ok) {
        throw new Error(`INSUFFICIENT_STOCK:${allocation.message}`);
      }

      let dailyRateTotal = 0;
      const orderLinesData = requestedLines.map((line) => {
        const subtotal = line.product.pricePerDay * line.quantity * durationDays;
        dailyRateTotal += line.product.pricePerDay * line.quantity;
        return {
          productId: line.product.id,
          quantity: line.quantity,
          pricePerDay: line.product.pricePerDay,
          subtotal,
        };
      });

      const totalAmount = dailyRateTotal * durationDays;
      const amountToPay =
        data.paymentChoice === PaymentChoice.DP_50
          ? Math.ceil(totalAmount * 0.5)
          : totalAmount;

      const order = await tx.order.create({
        data: {
          id: orderId,
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          customerAddress: data.customerAddress,
          destination: data.destination,
          transitPoint: data.transitPoint,
          guaranteeType: data.guaranteeType,
          startDate,
          endDate,
          durationDays,
          totalAmount,
          paymentChoice: data.paymentChoice,
          amountToPay,
          amountSettled: 0,
          paymentProofUrl,
          paymentStatus: PaymentStatus.WAITING_VERIFICATION,
          orderStatus: OrderStatus.PENDING,
          notes: data.notes || null,
          termsAccepted: true,
          orderLines: {
            create: orderLinesData,
          },
          allocations: {
            create: allocation.allocatedIds.map((assetId) => ({
              physicalAssetId: assetId,
            })),
          },
        },
        include: {
          orderLines: {
            include: { product: { select: { name: true } } },
          },
        },
      });

      return order;
    });

    const waMessage = buildWhatsAppOrderMessage({
      orderId: createdOrder.id,
      customerName: createdOrder.customerName,
      customerPhone: createdOrder.customerPhone,
      customerAddress: createdOrder.customerAddress,
      destination: createdOrder.destination,
      transitPoint: createdOrder.transitPoint,
      startDate: createdOrder.startDate,
      endDate: createdOrder.endDate,
      durationDays: createdOrder.durationDays,
      items: createdOrder.orderLines.map((line) => ({
        name: line.product.name,
        quantity: line.quantity,
      })),
      paymentChoice: createdOrder.paymentChoice,
      amountToPay: Number(createdOrder.amountToPay),
      totalAmount: Number(createdOrder.totalAmount),
    });

    const adminWa = process.env.NEXT_PUBLIC_ADMIN_WA || "6281234567890";

    return NextResponse.json(
      {
        order: {
          id: createdOrder.id,
          customerName: createdOrder.customerName,
          durationDays: createdOrder.durationDays,
          totalAmount: Number(createdOrder.totalAmount),
          amountToPay: Number(createdOrder.amountToPay),
          paymentChoice: createdOrder.paymentChoice,
          paymentProofUrl: createdOrder.paymentProofUrl,
        },
        whatsappMessage: waMessage,
        whatsappUrl: buildWhatsAppUrl(adminWa, waMessage),
      },
      { status: 201 }
    );
  } catch (error) {
    if (savedFilePath) {
      await unlink(savedFilePath).catch(() => {});
    }

    const message = error instanceof Error ? error.message : "";
    if (message === "PRODUCT_NOT_FOUND") {
      return NextResponse.json(
        { error: "Salah satu produk tidak ditemukan atau sedang nonaktif." },
        { status: 400 }
      );
    }
    if (message.startsWith("INSUFFICIENT_STOCK:")) {
      return NextResponse.json(
        { error: message.replace("INSUFFICIENT_STOCK:", "") },
        { status: 409 }
      );
    }

    console.error("POST /api/orders failed:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan pesanan. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
