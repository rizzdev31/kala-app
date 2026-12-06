export type TransitMode = "DELIVERY_SIDOARJO" | "PICKUP_BASECAMP";

export function formatRupiah(value: number | string): string {
  const num = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(num)) return "Rp 0";
  return `Rp ${Math.round(num).toLocaleString("id-ID")}`;
}

export function computeDurationDays(startDate: Date, endDate: Date): number {
  const diffMs = endDate.getTime() - startDate.getTime();
  if (diffMs <= 0) return 0;
  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  if (totalMinutes <= 0) return 1;
  return Math.max(1, Math.ceil(totalMinutes / (24 * 60)));
}

export function computeDurationHours(startDate: Date, endDate: Date): number {
  const diffMs = endDate.getTime() - startDate.getTime();
  if (diffMs <= 0) return 0;
  return Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10;
}

export function formatTanggalWIB(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";

  const dayStr = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);

  const timeStr = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  })
    .format(date)
    .replace(".", ":");

  return `${dayStr} (${timeStr} WIB)`;
}

export function formatShortDate(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  return digits;
}

export function isValidIndonesianPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, "");
  return /^(?:\+62|62|0)8[1-9][0-9]{6,11}$/.test(cleaned);
}

const SIDOARJO_KEYWORDS = [
  "sidoarjo",
  "porong",
  "waru",
  "taman",
  "krian",
  "buduran",
  "gedangan",
  "candi",
  "sukodono",
  "tulangan",
  "tanggulangin",
  "sedati",
  "jabon",
  "prambon",
  "krembung",
  "tarik",
  "wonoayu",
  "balongbendo",
];

export function isLikelySidoarjoAddress(address: string): boolean {
  const lower = address.toLowerCase();
  return SIDOARJO_KEYWORDS.some((kw) => lower.includes(kw));
}

export function transitPointLabel(point: TransitMode): string {
  return point === "DELIVERY_SIDOARJO"
    ? "Gratis Antar (Area Sidoarjo)"
    : "Ambil di Alamat kala.id (Luar Sidoarjo)";
}

export function getWIBMinutesOfDay(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

export function isDeliveryTimeAllowed(date: Date): boolean {
  const mins = getWIBMinutesOfDay(date);
  // Batas jam antar: maksimal 20:00 WIB (1200). Pukul 20:01 - 04:00 khusus pengembalian.
  return mins > 4 * 60 && mins <= 20 * 60;
}

export function getBasecampReturnInfo(): {
  address: string;
  mapsUrl: string;
  embedUrl: string;
} {
  return {
    address:
      process.env.NEXT_PUBLIC_BASECAMP_ADDRESS ||
      "Basecamp kala.id (Sidoarjo)",
    mapsUrl: (
      process.env.NEXT_PUBLIC_BASECAMP_MAPS_URL ||
      "https://maps.app.goo.gl/7X8pVLoC1i3W64N8A"
    ).trim(),
    embedUrl: (
      process.env.NEXT_PUBLIC_BASECAMP_EMBED_URL ||
      "https://www.google.com/maps/embed?pb=!1m14!1m12!1m3!1d247.2211933400465!2d112.74549754695295!3d-7.516021497197915!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e0!3m2!1sen!2sid!4v1796542845513!5m2!1sen!2sid"
    ).trim(),
  };
}

export type GuaranteeOption = "EKTP" | "SIM" | "PASPOR" | "KK";

export function guaranteeTypeLabel(type: GuaranteeOption): string {
  if (type === "EKTP") return "e-KTP Asli";
  if (type === "SIM") return "SIM Asli";
  if (type === "PASPOR") return "Paspor Asli";
  return "Kartu Keluarga (KK) Asli";
}

export interface WhatsAppOrderPayload {
  orderId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  destination: string;
  transitPoint: TransitMode;
  startDate: Date | string;
  endDate: Date | string;
  durationDays: number;
  items: Array<{ name: string; quantity: number }>;
  paymentChoice: "DP_50" | "FULL_100";
  amountToPay: number;
  totalAmount: number;
}

export function buildWhatsAppOrderMessage(payload: WhatsAppOrderPayload): string {
  const itemLines = payload.items
    .map((item) => `  - ${item.quantity}x ${item.name}`)
    .join("\n");

  const paymentLabel =
    payload.paymentChoice === "DP_50"
      ? `DP 50% (${formatRupiah(payload.amountToPay)}) dari Total ${formatRupiah(payload.totalAmount)}`
      : `Lunas 100% (${formatRupiah(payload.amountToPay)})`;

  const basecamp = getBasecampReturnInfo();
  const returnLine = basecamp.mapsUrl
    ? `${basecamp.address} (${basecamp.mapsUrl})`
    : basecamp.address;
  const handoverLabel =
    payload.transitPoint === "DELIVERY_SIDOARJO"
      ? "Jadwal Pengantaran"
      : "Jadwal Pengambilan";

  return [
    "Halo Admin kala.id, saya telah mengisi formulir sewa dan mengunggah bukti bayar:",
    "",
    `• ID Pesanan: ${payload.orderId}`,
    `• Nama Pemesan: ${payload.customerName}`,
    `• WhatsApp: ${payload.customerPhone}`,
    `• Alamat: ${payload.customerAddress}`,
    `• Tujuan: ${payload.destination}`,
    `• Pengambilan / Antar: ${transitPointLabel(payload.transitPoint)}`,
    `• ${handoverLabel}: ${formatTanggalWIB(payload.startDate)}`,
    `• Batas Pengembalian: ${formatTanggalWIB(payload.endDate)}`,
    `• Durasi Sewa: ${payload.durationDays} Hari (${payload.durationDays * 24} jam)`,
    `• Titik Pengembalian: ${returnLine}`,
    "• Unit Disewa:",
    itemLines,
    `• Pembayaran: ${paymentLabel}`,
    "",
    "Mohon diverifikasi pembayarannya. Terima kasih!",
  ].join("\n");
}

export function buildWhatsAppUrl(adminPhone: string, message: string): string {
  const target = normalizePhoneForWhatsApp(adminPhone || "6281234567890");
  return `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
}
