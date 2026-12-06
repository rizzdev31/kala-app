"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  formatRupiah,
  formatShortDate,
  formatTanggalWIB,
  guaranteeTypeLabel,
  normalizePhoneForWhatsApp,
  transitPointLabel,
  type GuaranteeOption,
  type TransitMode,
} from "@/lib/format";
import { SiteHeader } from "./SiteHeader";
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  EyeIcon,
  WhatsAppIcon,
} from "./KalaIcons";

type OrderStatus = "PENDING" | "CONFIRMED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
type PaymentStatus = "UNPAID" | "WAITING_VERIFICATION" | "VERIFIED" | "REJECTED";
type AssetCondition = "READY" | "MAINTENANCE" | "DAMAGED";

interface OrderRecord {
  id: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  destination: string;
  transitPoint: TransitMode;
  guaranteeType: GuaranteeOption;
  startDate: string;
  endDate: string;
  durationDays: number;
  totalAmount: number;
  paymentChoice: "DP_50" | "FULL_100";
  amountToPay: number;
  amountSettled: number;
  paymentProofUrl: string | null;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  notes: string | null;
  createdAt: string;
  orderLines: Array<{
    id: string;
    quantity: number;
    pricePerDay: number;
    subtotal: number;
    product: { id: string; name: string; slug: string };
  }>;
  allocations: Array<{
    id: string;
    physicalAsset: { id: string; assetCode: string; name: string };
  }>;
}

interface PhysicalAssetRecord {
  id: string;
  assetCode: string;
  name: string;
  category: string;
  condition: AssetCondition;
}

interface CatalogProductRecord {
  id: string;
  slug: string;
  name: string;
  type: "BUNDLE" | "SINGLE";
  pricePerDay: number;
  description: string | null;
  isActive: boolean;
}

interface AdminDashboardProps {
  adminName: string;
  adminUsername: string;
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "Menunggu Verifikasi",
  CONFIRMED: "Dikonfirmasi",
  ACTIVE: "Sedang Berjalan",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  PENDING: "bg-amber-100 text-amber-900 border-amber-300",
  CONFIRMED: "bg-[#E7F2EC] text-[#244A36] border-[#244A36]/30",
  ACTIVE: "bg-sky-100 text-sky-900 border-sky-300",
  COMPLETED: "bg-stone-200 text-stone-800 border-stone-300",
  CANCELLED: "bg-[#FEF3F2] text-[#B42318] border-[#B42318]/30",
};

export function AdminDashboard({
  adminName,
  adminUsername,
}: AdminDashboardProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "incoming" | "transactions" | "inventory"
  >("incoming");

  // Orders state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [kpi, setKpi] = useState({
    pendingTodayCount: 0,
    pendingTotalCount: 0,
    activeCount: 0,
  });
  const [txFilter, setTxFilter] = useState<"ALL" | OrderStatus>("ALL");
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Inventory state
  const [assets, setAssets] = useState<PhysicalAssetRecord[]>([]);
  const [products, setProducts] = useState<CatalogProductRecord[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [loadingInventory, setLoadingInventory] = useState(false);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const [inventoryBusyId, setInventoryBusyId] = useState<string | null>(null);

  // Feedback banner
  const [toastMessage, setToastMessage] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  // Proof preview <dialog>
  const proofDialogRef = useRef<HTMLDialogElement | null>(null);
  const [previewOrder, setPreviewOrder] = useState<OrderRecord | null>(null);

  // Confirm reject/cancel <dialog>
  const confirmDialogRef = useRef<HTMLDialogElement | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    orderId: string;
    action: "REJECT" | "CANCEL";
    label: string;
  } | null>(null);

  const fetchOrders = useCallback(async () => {
    setLoadingOrders(true);
    setOrdersError(null);
    try {
      const params = new URLSearchParams();
      if (activeTab === "incoming") {
        params.set("scope", "INCOMING");
      } else {
        params.set("scope", "ALL");
        params.set("status", txFilter);
      }

      const res = await fetch(`/api/admin/orders?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat pesanan.");

      setOrders(data.orders);
      setKpi(data.kpi);
    } catch (err) {
      setOrdersError(
        err instanceof Error ? err.message : "Gagal memuat data transaksi."
      );
    } finally {
      setLoadingOrders(false);
    }
  }, [activeTab, txFilter, router]);

  const fetchInventory = useCallback(async () => {
    setLoadingInventory(true);
    setInventoryError(null);
    try {
      const res = await fetch("/api/admin/inventory", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat inventaris.");

      setAssets(data.assets);
      setProducts(data.products);
      const drafts: Record<string, string> = {};
      for (const p of data.products as CatalogProductRecord[]) {
        drafts[p.id] = String(p.pricePerDay);
      }
      setPriceDrafts(drafts);
    } catch (err) {
      setInventoryError(
        err instanceof Error ? err.message : "Gagal memuat inventaris."
      );
    } finally {
      setLoadingInventory(false);
    }
  }, [router]);

  useEffect(() => {
    if (activeTab === "inventory") {
      void fetchInventory();
    } else {
      void fetchOrders();
    }
  }, [activeTab, fetchOrders, fetchInventory]);

  // Light-dismiss fallback for browsers without native dialog closedby
  useEffect(() => {
    const setupBackdropDismiss = (
      dialog: HTMLDialogElement | null,
      onClose: () => void
    ) => {
      if (!dialog) return () => {};
      if ("closedBy" in HTMLDialogElement.prototype) return () => {};
      const handleClick = (e: MouseEvent) => {
        if (e.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= e.clientY &&
          e.clientY <= rect.top + rect.height &&
          rect.left <= e.clientX &&
          e.clientX <= rect.left + rect.width;
        if (!inside) {
          dialog.close();
          onClose();
        }
      };
      dialog.addEventListener("click", handleClick);
      return () => dialog.removeEventListener("click", handleClick);
    };

    const clean1 = setupBackdropDismiss(proofDialogRef.current, () =>
      setPreviewOrder(null)
    );
    const clean2 = setupBackdropDismiss(confirmDialogRef.current, () =>
      setPendingConfirm(null)
    );
    return () => {
      clean1();
      clean2();
    };
  }, []);

  const showToast = (kind: "ok" | "error", text: string) => {
    setToastMessage({ kind, text });
    setTimeout(() => {
      setToastMessage((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const handleOrderAction = async (
    orderId: string,
    action: "VERIFY" | "REJECT" | "CHECKOUT" | "SETTLE" | "CHECKIN" | "CANCEL"
  ) => {
    setActionBusyId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui pesanan.");

      const labels: Record<typeof action, string> = {
        VERIFY: `Pesanan ${orderId} diverifikasi & unit dikunci.`,
        REJECT: `Pesanan ${orderId} ditolak & slot stok dibuka kembali.`,
        CHECKOUT: `Serah terima alat untuk ${orderId} dicatat (Sedang Berjalan).`,
        SETTLE: `Pelunasan sisa tagihan ${orderId} dicatat.`,
        CHECKIN: `Pengembalian alat ${orderId} selesai (Completed).`,
        CANCEL: `Pesanan ${orderId} dibatalkan & unit dilepas.`,
      };
      showToast("ok", labels[action]);
      await fetchOrders();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal memproses aksi."
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleToggleAsset = async (
    asset: PhysicalAssetRecord,
    nextCondition: AssetCondition
  ) => {
    setInventoryBusyId(asset.id);
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "asset",
          id: asset.id,
          condition: nextCondition,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengubah kondisi aset.");

      setAssets((prev) =>
        prev.map((a) =>
          a.id === asset.id ? { ...a, condition: nextCondition } : a
        )
      );
      showToast(
        "ok",
        `Status ${asset.assetCode} diubah ke ${
          nextCondition === "READY"
            ? "Siap Sewa"
            : nextCondition === "MAINTENANCE"
              ? "Maintenance / Dicuci"
              : "Rusak"
        }.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal mengubah status aset."
      );
    } finally {
      setInventoryBusyId(null);
    }
  };

  const handleSaveProductPrice = async (product: CatalogProductRecord) => {
    const parsedPrice = Number(priceDrafts[product.id]);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1000) {
      showToast("error", "Tarif harian minimal Rp 1.000.");
      return;
    }

    setInventoryBusyId(product.id);
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "product",
          id: product.id,
          pricePerDay: parsedPrice,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui harga.");

      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, pricePerDay: parsedPrice } : p
        )
      );
      showToast(
        "ok",
        `Tarif ${product.name} diperbarui menjadi ${formatRupiah(parsedPrice)}/hari.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal menyimpan tarif."
      );
    } finally {
      setInventoryBusyId(null);
    }
  };

  const handleToggleProductActive = async (product: CatalogProductRecord) => {
    setInventoryBusyId(product.id);
    try {
      const nextActive = !product.isActive;
      const res = await fetch("/api/admin/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "product",
          id: product.id,
          isActive: nextActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengubah visibilitas.");

      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, isActive: nextActive } : p
        )
      );
      showToast(
        "ok",
        `${product.name} sekarang ${nextActive ? "aktif di form publik" : "disembunyikan dari form publik"}.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal mengubah status produk."
      );
    } finally {
      setInventoryBusyId(null);
    }
  };

  const openProofModal = (order: OrderRecord) => {
    setPreviewOrder(order);
    proofDialogRef.current?.showModal();
  };

  const openConfirmModal = (
    orderId: string,
    action: "REJECT" | "CANCEL",
    label: string
  ) => {
    setPendingConfirm({ orderId, action, label });
    confirmDialogRef.current?.showModal();
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  return (
    <div className="min-h-dvh">
      <SiteHeader
        currentPath="admin-dashboard"
        adminUsername={adminUsername}
        onAdminLogout={() => void handleLogout()}
      />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Header & Focused KPI Strip */}
        <div className="flex flex-col justify-between gap-4 border-b border-stone-900/15 pb-6 md:flex-row md:items-end">
          <div>
            <h1 className="font-bold text-[#111827]">
              Dashboard Operasional kala.id
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Halo {adminName}. Kelola verifikasi transfer, pengantaran area
              Sidoarjo &amp; pengambilan di alamat, serta kesiapan unit fisik.
            </p>
          </div>

          <dl className="grid grid-cols-3 gap-3 sm:gap-5">
            <div className="glass-subcard rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#374151]">
                Masuk Hari Ini
              </dt>
              <dd className="mt-0.5 text-xl font-bold text-[#C83700] tabular-nums">
                {kpi.pendingTodayCount}
              </dd>
            </div>
            <div className="glass-subcard rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#374151]">
                Antrean Verifikasi
              </dt>
              <dd className="mt-0.5 text-xl font-bold text-[#111827] tabular-nums">
                {kpi.pendingTotalCount}
              </dd>
            </div>
            <div className="glass-subcard rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#374151]">
                Sedang Berjalan
              </dt>
              <dd className="mt-0.5 text-xl font-bold text-[#1D3D2C] tabular-nums">
                {kpi.activeCount}
              </dd>
            </div>
          </dl>
        </div>

        {/* Live Action Feedback Toast */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
              toastMessage.kind === "ok"
                ? "border-[#244A36]/30 bg-[#E7F2EC] text-[#244A36]"
                : "border-[#B42318]/30 bg-[#FEF3F2] text-[#B42318]"
            }`}
          >
            <div className="flex items-center gap-2">
              {toastMessage.kind === "ok" ? (
                <CheckIcon className="h-4 w-4 shrink-0" />
              ) : (
                <AlertIcon className="h-4 w-4 shrink-0" />
              )}
              <span>{toastMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Tutup notifikasi"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-black/5"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 3 Core Menus Navigation */}
        <div
          role="tablist"
          aria-label="Menu Backoffice"
          className="mt-6 flex flex-wrap gap-2 border-b border-stone-900/15 pb-3"
        >
          {[
            { id: "incoming", label: "1. Pesanan Masuk" },
            { id: "transactions", label: "2. Data Transaksi" },
            { id: "inventory", label: "3. Inventaris & Produk" },
          ].map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() =>
                  setActiveTab(
                    tab.id as "incoming" | "transactions" | "inventory"
                  )
                }
                className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors ${
                  selected
                    ? "bg-[#161B20] text-white"
                    : "border border-stone-900/15 bg-white text-[#111827] hover:bg-stone-100"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ============================================================
            MENU 1 & 2: PESANAN MASUK / DATA TRANSAKSI
            ============================================================ */}
        {activeTab !== "inventory" && (
          <section className="mt-6">
            {activeTab === "transactions" && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Filter status transaksi">
                  {(
                    [
                      { key: "ALL", label: "Semua" },
                      { key: "CONFIRMED", label: "Dikonfirmasi" },
                      { key: "ACTIVE", label: "Sedang Berjalan" },
                      { key: "COMPLETED", label: "Selesai" },
                      { key: "CANCELLED", label: "Dibatalkan" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setTxFilter(f.key)}
                      className={`min-h-10 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                        txFilter === f.key
                          ? "bg-[#C83700] text-white"
                          : "border border-stone-900/15 bg-white text-[#111827] hover:bg-stone-100"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <a
                  href={`/api/admin/orders/export?status=${txFilter}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-stone-900/20 bg-white px-4 text-xs font-semibold text-[#111827] hover:bg-stone-100"
                >
                  <DownloadIcon className="h-4 w-4" />
                  <span>Ekspor CSV</span>
                </a>
              </div>
            )}

            {loadingOrders && (
              <div
                role="status"
                className="rounded-xl border border-stone-900/12 bg-white px-4 py-8 text-center text-sm text-[#4B5563]"
              >
                Memuat daftar pesanan dari database...
              </div>
            )}

            {!loadingOrders && ordersError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B42318]/30 bg-[#FEF3F2] px-4 py-4 text-sm text-[#B42318]"
              >
                <span>{ordersError}</span>
                <button
                  type="button"
                  onClick={() => void fetchOrders()}
                  className="min-h-10 rounded-lg border border-[#B42318]/40 bg-white px-3 text-xs font-semibold"
                >
                  Muat Ulang
                </button>
              </div>
            )}

            {!loadingOrders && !ordersError && orders.length === 0 && (
              <div className="rounded-xl border border-stone-900/12 bg-white px-5 py-10 text-center">
                <p className="text-sm font-semibold text-[#111827]">
                  {activeTab === "incoming"
                    ? "Belum ada pesanan baru yang menunggu verifikasi."
                    : "Tidak ada transaksi pada filter status ini."}
                </p>
                <p className="mt-1 text-xs text-[#4B5563]">
                  {activeTab === "incoming"
                    ? "Pesanan baru dari formulir publik akan muncul di sini beserta bukti transfer QRIS-nya."
                    : "Ubah filter status atau buat pesanan uji coba melalui halaman Form Sewa."}
                </p>
              </div>
            )}

            {!loadingOrders && !ordersError && orders.length > 0 && (
              <>
                {/* Desktop / Tablet Semantic Table */}
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Tabel daftar pesanan"
                  className="glass-panel hidden overflow-x-auto rounded-2xl md:block"
                >
                  <table className="w-full border-collapse text-left text-sm">
                    <caption className="visually-hidden">
                      Daftar pesanan sewa kala.id
                    </caption>
                    <thead className="border-b border-stone-900/10 bg-white/45 text-xs font-semibold uppercase tracking-wide text-[#374151]">
                      <tr>
                        <th scope="col" className="px-4 py-3">
                          ID &amp; Tanggal
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Pemesan &amp; WA
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Jadwal &amp; Pengantaran
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Produk &amp; Unit Fisik
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Pembayaran
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Bukti &amp; Status
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Aksi Cepat
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-900/10 align-top">
                      {orders.map((order) => {
                        const isBusy = actionBusyId === order.id;
                        const remaining = Math.max(
                          0,
                          order.totalAmount - order.amountSettled
                        );
                        const waLink = `https://wa.me/${normalizePhoneForWhatsApp(order.customerPhone)}`;

                        return (
                          <tr key={order.id} className="hover:bg-stone-50/70">
                            <td className="px-4 py-3.5">
                              <p className="font-mono-ref text-xs font-semibold text-[#111827]">
                                {order.id}
                              </p>
                              <p className="mt-1 text-xs text-[#4B5563]">
                                {formatShortDate(order.createdAt)}
                              </p>
                            </td>

                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-[#111827]">
                                {order.customerName}
                              </p>
                              <a
                                href={waLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#244A36] underline underline-offset-2"
                              >
                                <WhatsAppIcon className="h-3.5 w-3.5" />
                                <span>{order.customerPhone}</span>
                              </a>
                              <p className="mt-1 text-xs text-[#4B5563]">
                                {order.destination}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#4B5563]">
                                {order.customerAddress}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 text-xs">
                              <p className="font-semibold text-[#111827]">
                                {order.durationDays} Hari
                              </p>
                              <p className="mt-0.5 text-[#4B5563]">
                                Ambil: {formatTanggalWIB(order.startDate)}
                              </p>
                              <p className="text-[#4B5563]">
                                Kembali: {formatTanggalWIB(order.endDate)}
                              </p>
                              <p className="mt-1 font-medium text-[#111827]">
                                {transitPointLabel(order.transitPoint)} &middot;{" "}
                                {guaranteeTypeLabel(order.guaranteeType)}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 text-xs">
                              <ul className="space-y-0.5 font-medium text-[#111827]">
                                {order.orderLines.map((line) => (
                                  <li key={line.id}>
                                    {line.quantity}x {line.product.name}
                                  </li>
                                ))}
                              </ul>
                              {order.allocations.length > 0 && (
                                <p className="font-mono-ref mt-1.5 text-[11px] text-[#4B5563]">
                                  {order.allocations
                                    .map((a) => a.physicalAsset.assetCode)
                                    .join(", ")}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3.5 text-xs tabular-nums">
                              <p className="font-semibold text-[#111827]">
                                {order.paymentChoice === "DP_50"
                                  ? "DP 50%"
                                  : "Lunas 100%"}
                              </p>
                              <p className="mt-0.5 text-[#4B5563]">
                                Transfer:{" "}
                                <strong className="text-[#111827]">
                                  {formatRupiah(order.amountToPay)}
                                </strong>
                              </p>
                              <p className="text-[#4B5563]">
                                Total: {formatRupiah(order.totalAmount)}
                              </p>
                              {remaining > 0 &&
                                order.orderStatus !== "CANCELLED" && (
                                  <p className="mt-0.5 font-semibold text-[#C83700]">
                                    Sisa: {formatRupiah(remaining)}
                                  </p>
                                )}
                            </td>

                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-block rounded-md border px-2 py-0.5 text-xs font-semibold ${ORDER_STATUS_STYLES[order.orderStatus]}`}
                              >
                                {ORDER_STATUS_LABELS[order.orderStatus]}
                              </span>
                              {order.paymentProofUrl && (
                                <button
                                  type="button"
                                  onClick={() => openProofModal(order)}
                                  className="mt-2 flex min-h-9 items-center gap-1.5 rounded-lg border border-stone-900/20 bg-white px-2.5 text-xs font-semibold text-[#111827] hover:bg-stone-100"
                                >
                                  <EyeIcon className="h-3.5 w-3.5" />
                                  <span>Lihat Bukti</span>
                                </button>
                              )}
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="flex flex-col gap-1.5">
                                {order.orderStatus === "PENDING" && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleOrderAction(
                                          order.id,
                                          "VERIFY"
                                        )
                                      }
                                      className="min-h-10 rounded-lg bg-[#244A36] px-3 text-xs font-semibold text-white hover:bg-[#1b3829] disabled:opacity-50"
                                    >
                                      Verifikasi &amp; Terima
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        openConfirmModal(
                                          order.id,
                                          "REJECT",
                                          `Tolak bukti transfer dan buka kembali stok untuk ${order.id}?`
                                        )
                                      }
                                      className="min-h-10 rounded-lg border border-[#B42318]/40 bg-white px-3 text-xs font-semibold text-[#B42318] hover:bg-red-50 disabled:opacity-50"
                                    >
                                      Tolak / Batal
                                    </button>
                                  </>
                                )}

                                {order.orderStatus === "CONFIRMED" && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleOrderAction(
                                          order.id,
                                          "CHECKOUT"
                                        )
                                      }
                                      className="min-h-10 rounded-lg bg-[#161B20] px-3 text-xs font-semibold text-white hover:bg-[#2b333d] disabled:opacity-50"
                                    >
                                      Serah Terima (Check-Out)
                                    </button>
                                    {remaining > 0 && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleOrderAction(
                                            order.id,
                                            "SETTLE"
                                          )
                                        }
                                        className="min-h-10 rounded-lg border border-[#C83700] bg-white px-3 text-xs font-semibold text-[#C83700] hover:bg-orange-50 disabled:opacity-50"
                                      >
                                        Lunasi Sisa ({formatRupiah(remaining)})
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        openConfirmModal(
                                          order.id,
                                          "CANCEL",
                                          `Batalkan pesanan ${order.id} dan lepaskan unit fisik?`
                                        )
                                      }
                                      className="min-h-9 rounded-lg px-2 text-xs font-medium text-[#B42318] underline underline-offset-2"
                                    >
                                      Batalkan
                                    </button>
                                  </>
                                )}

                                {order.orderStatus === "ACTIVE" && (
                                  <>
                                    {remaining > 0 && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleOrderAction(
                                            order.id,
                                            "SETTLE"
                                          )
                                        }
                                        className="min-h-10 rounded-lg border border-[#C83700] bg-white px-3 text-xs font-semibold text-[#C83700] hover:bg-orange-50 disabled:opacity-50"
                                      >
                                        Lunasi Sisa ({formatRupiah(remaining)})
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleOrderAction(
                                          order.id,
                                          "CHECKIN"
                                        )
                                      }
                                      className="min-h-10 rounded-lg bg-[#244A36] px-3 text-xs font-semibold text-white hover:bg-[#1b3829] disabled:opacity-50"
                                    >
                                      Catat Kembali (Check-In)
                                    </button>
                                  </>
                                )}

                                {(order.orderStatus === "COMPLETED" ||
                                  order.orderStatus === "CANCELLED") && (
                                  <span className="text-xs text-[#4B5563]">
                                    Arsip selesai
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Ledger Cards (< md) */}
                <div className="space-y-3 md:hidden">
                  {orders.map((order) => {
                    const isBusy = actionBusyId === order.id;
                    const remaining = Math.max(
                      0,
                      order.totalAmount - order.amountSettled
                    );
                    const waLink = `https://wa.me/${normalizePhoneForWhatsApp(order.customerPhone)}`;

                    return (
                      <article
                        key={order.id}
                        className="glass-panel rounded-2xl p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-900/10 pb-2.5">
                          <span className="font-mono-ref text-xs font-bold text-[#111827]">
                            {order.id}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${ORDER_STATUS_STYLES[order.orderStatus]}`}
                          >
                            {ORDER_STATUS_LABELS[order.orderStatus]}
                          </span>
                        </div>

                        <div className="mt-3 space-y-1.5 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#111827]">
                              {order.customerName}
                            </span>
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[#244A36] underline"
                            >
                              <WhatsAppIcon className="h-3.5 w-3.5" />
                              <span>{order.customerPhone}</span>
                            </a>
                          </div>
                          <p className="text-xs text-[#4B5563]">
                            {order.destination} &middot;{" "}
                            {transitPointLabel(order.transitPoint)} &middot;{" "}
                            {guaranteeTypeLabel(order.guaranteeType)}
                          </p>
                          <p className="text-xs text-[#111827]">
                            {order.durationDays} Hari:{" "}
                            {formatShortDate(order.startDate)} s/d{" "}
                            {formatShortDate(order.endDate)}
                          </p>
                          <p className="text-xs font-medium text-[#111827]">
                            {order.orderLines
                              .map((l) => `${l.quantity}x ${l.product.name}`)
                              .join(", ")}
                          </p>
                          <p className="text-xs font-semibold text-[#111827] tabular-nums">
                            {order.paymentChoice === "DP_50"
                              ? "DP 50%"
                              : "Lunas 100%"}{" "}
                            ({formatRupiah(order.amountToPay)} / Total{" "}
                            {formatRupiah(order.totalAmount)})
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">
                          {order.paymentProofUrl && (
                            <button
                              type="button"
                              onClick={() => openProofModal(order)}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-stone-900/20 bg-white px-3 text-xs font-semibold text-[#111827]"
                            >
                              <EyeIcon className="h-4 w-4" />
                              <span>Lihat Bukti</span>
                            </button>
                          )}

                          {order.orderStatus === "PENDING" && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleOrderAction(order.id, "VERIFY")
                                }
                                className="min-h-11 flex-1 rounded-lg bg-[#244A36] px-3 text-xs font-semibold text-white"
                              >
                                Verifikasi &amp; Terima
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  openConfirmModal(
                                    order.id,
                                    "REJECT",
                                    `Tolak bukti transfer dan buka kembali stok untuk ${order.id}?`
                                  )
                                }
                                className="min-h-11 rounded-lg border border-[#B42318]/40 bg-white px-3 text-xs font-semibold text-[#B42318]"
                              >
                                Tolak
                              </button>
                            </>
                          )}

                          {order.orderStatus === "CONFIRMED" && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleOrderAction(order.id, "CHECKOUT")
                                }
                                className="min-h-11 flex-1 rounded-lg bg-[#161B20] px-3 text-xs font-semibold text-white"
                              >
                                Serah Terima
                              </button>
                              {remaining > 0 && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleOrderAction(order.id, "SETTLE")
                                  }
                                  className="min-h-11 rounded-lg border border-[#C83700] bg-white px-3 text-xs font-semibold text-[#C83700]"
                                >
                                  Lunasi ({formatRupiah(remaining)})
                                </button>
                              )}
                            </>
                          )}

                          {order.orderStatus === "ACTIVE" && (
                            <>
                              {remaining > 0 && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleOrderAction(order.id, "SETTLE")
                                  }
                                  className="min-h-11 rounded-lg border border-[#C83700] bg-white px-3 text-xs font-semibold text-[#C83700]"
                                >
                                  Lunasi ({formatRupiah(remaining)})
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleOrderAction(order.id, "CHECKIN")
                                }
                                className="min-h-11 flex-1 rounded-lg bg-[#244A36] px-3 text-xs font-semibold text-white"
                              >
                                Catat Kembali (Check-In)
                              </button>
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {/* ============================================================
            MENU 3: PENGATURAN PRODUK & INVENTARIS FISIK
            ============================================================ */}
        {activeTab === "inventory" && (
          <section className="mt-6 space-y-8">
            {loadingInventory && (
              <div
                role="status"
                className="rounded-xl border border-stone-900/12 bg-white px-4 py-8 text-center text-sm text-[#4B5563]"
              >
                Memuat daftar aset fisik dan katalog...
              </div>
            )}

            {!loadingInventory && inventoryError && (
              <div
                role="alert"
                className="flex items-center justify-between rounded-xl border border-[#B42318]/30 bg-[#FEF3F2] px-4 py-4 text-sm text-[#B42318]"
              >
                <span>{inventoryError}</span>
                <button
                  type="button"
                  onClick={() => void fetchInventory()}
                  className="min-h-10 rounded-lg border border-[#B42318]/40 bg-white px-3 text-xs font-semibold"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            {!loadingInventory && !inventoryError && (
              <>
                {/* 3A: 8 Physical Assets */}
                <div>
                  <div className="border-b border-stone-900/15 pb-2.5">
                    <h2 className="font-bold text-[#111827]">
                      Status Fisik Unit Riil Gudang ({assets.length} Unit)
                    </h2>
                    <p className="mt-0.5 text-xs text-[#4B5563]">
                      Mengubah unit ke <strong>Maintenance</strong> otomatis
                      menonaktifkan produk dan paket terkait di form publik.
                    </p>
                  </div>

                  <div className="glass-panel mt-3 divide-y divide-stone-900/10 rounded-2xl">
                    {assets.map((asset) => {
                      const busy = inventoryBusyId === asset.id;
                      const isReady = asset.condition === "READY";

                      return (
                        <div
                          key={asset.id}
                          className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-ref text-xs font-bold text-[#111827]">
                                {asset.assetCode}
                              </span>
                              <span
                                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                  isReady
                                    ? "border-[#244A36]/30 bg-[#E7F2EC] text-[#244A36]"
                                    : "border-amber-300 bg-amber-100 text-amber-900"
                                }`}
                              >
                                {asset.condition === "READY"
                                  ? "READY (Siap Sewa)"
                                  : asset.condition === "MAINTENANCE"
                                    ? "MAINTENANCE (Dicuci/Servis)"
                                    : "RUSAK"}
                              </span>
                            </div>
                            <p className="mt-0.5 text-sm font-medium text-[#111827]">
                              {asset.name}
                            </p>
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy || isReady}
                              onClick={() =>
                                void handleToggleAsset(asset, "READY")
                              }
                              className={`min-h-11 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                                isReady
                                  ? "bg-[#244A36] text-white"
                                  : "border border-stone-900/20 bg-white text-[#111827] hover:bg-stone-100"
                              }`}
                            >
                              Tandai Siap
                            </button>
                            <button
                              type="button"
                              disabled={
                                busy || asset.condition === "MAINTENANCE"
                              }
                              onClick={() =>
                                void handleToggleAsset(asset, "MAINTENANCE")
                              }
                              className={`min-h-11 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                                asset.condition === "MAINTENANCE"
                                  ? "bg-[#C83700] text-white"
                                  : "border border-stone-900/20 bg-white text-[#111827] hover:bg-stone-100"
                              }`}
                            >
                              Maintenance
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3B: Catalog & Pricing */}
                <div>
                  <div className="border-b border-stone-900/15 pb-2.5">
                    <h2 className="font-bold text-[#111827]">
                      Katalog Paket &amp; Penyesuaian Tarif Harian
                    </h2>
                    <p className="mt-0.5 text-xs text-[#4B5563]">
                      Ubah harga sewa per hari atau sembunyikan paket dari form
                      publik.
                    </p>
                  </div>

                  <div className="glass-panel mt-3 divide-y divide-stone-900/10 rounded-2xl">
                    {products.map((product) => {
                      const busy = inventoryBusyId === product.id;

                      return (
                        <div
                          key={product.id}
                          className="flex flex-col justify-between gap-3 px-4 py-4 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#111827]">
                                {product.name}
                              </span>
                              <span className="rounded border border-stone-300 bg-stone-100 px-1.5 py-0.5 text-[11px] font-semibold text-[#4B5563]">
                                {product.type === "BUNDLE" ? "Paket" : "Satuan"}
                              </span>
                              {!product.isActive && (
                                <span className="text-xs font-semibold text-[#B42318]">
                                  [Disembunyikan]
                                </span>
                              )}
                            </div>
                            {product.description && (
                              <p className="mt-0.5 text-xs text-[#4B5563]">
                                {product.description}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={`price-${product.id}`}
                              className="visually-hidden"
                            >
                              Tarif harian {product.name}
                            </label>
                            <input
                              id={`price-${product.id}`}
                              type="text"
                              inputMode="numeric"
                              value={priceDrafts[product.id] ?? ""}
                              onChange={(e) =>
                                setPriceDrafts((prev) => ({
                                  ...prev,
                                  [product.id]: e.target.value.replace(
                                    /\D/g,
                                    ""
                                  ),
                                }))
                              }
                              className="doc-input w-28 min-h-11 py-2 text-right text-sm tabular-nums"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleSaveProductPrice(product)
                              }
                              className="min-h-11 rounded-lg bg-[#161B20] px-3.5 text-xs font-semibold text-white hover:bg-[#2a323b] disabled:opacity-50"
                            >
                              Simpan Tarif
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleToggleProductActive(product)
                              }
                              className={`min-h-11 rounded-lg border px-3.5 text-xs font-semibold ${
                                product.isActive
                                  ? "border-stone-900/20 bg-white text-[#111827] hover:bg-stone-100"
                                  : "border-[#244A36]/30 bg-[#E7F2EC] text-[#244A36]"
                              }`}
                            >
                              {product.isActive ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </section>
        )}
      </main>

      {/* Native <dialog> Modal: Bukti Transfer QRIS (Glassmorphic Focal Surface) */}
      <dialog
        ref={proofDialogRef}
        closedby="any"
        aria-labelledby="proof-dialog-title"
        onClose={() => setPreviewOrder(null)}
        className="kala-dialog glass-surface w-full p-0"
      >
        {previewOrder && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4 border-b border-stone-900/12 pb-3">
              <div>
                <h1
                  id="proof-dialog-title"
                  className="text-base font-bold text-[#111827]"
                >
                  Bukti Transfer &middot; {previewOrder.id}
                </h1>
                <p className="mt-0.5 text-xs text-[#4B5563]">
                  {previewOrder.customerName} &middot;{" "}
                  {previewOrder.paymentChoice === "DP_50"
                    ? "DP 50%"
                    : "Lunas 100%"}{" "}
                  ({formatRupiah(previewOrder.amountToPay)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => proofDialogRef.current?.close()}
                aria-label="Tutup pratinjau bukti"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-900/15 bg-white text-[#111827] hover:bg-stone-100"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex justify-center rounded-xl border border-stone-900/10 bg-white p-3">
              {previewOrder.paymentProofUrl ? (
                <img
                  src={previewOrder.paymentProofUrl}
                  alt={`Bukti bayar ${previewOrder.id}`}
                  className="max-h-[60dvh] w-auto rounded object-contain"
                />
              ) : (
                <p className="py-10 text-sm text-[#4B5563]">
                  Tidak ada gambar bukti pembayaran.
                </p>
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => proofDialogRef.current?.close()}
                className="min-h-11 rounded-lg border border-stone-900/20 bg-white px-4 text-xs font-semibold text-[#111827]"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Native <dialog> Modal: Konfirmasi Tolak / Batal */}
      <dialog
        ref={confirmDialogRef}
        closedby="any"
        aria-labelledby="confirm-dialog-title"
        onClose={() => setPendingConfirm(null)}
        className="kala-dialog glass-surface w-full max-w-md p-0"
      >
        {pendingConfirm && (
          <div className="p-5 sm:p-6">
            <h1
              id="confirm-dialog-title"
              className="text-base font-bold text-[#111827]"
            >
              Konfirmasi Pembatalan Pesanan
            </h1>
            <p className="mt-2 text-sm text-[#4B5563]">
              {pendingConfirm.label}
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                autoFocus
                onClick={() => confirmDialogRef.current?.close()}
                className="min-h-11 rounded-lg border border-stone-900/20 bg-white px-4 text-xs font-semibold text-[#111827]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingConfirm;
                  confirmDialogRef.current?.close();
                  void handleOrderAction(target.orderId, target.action);
                }}
                className="min-h-11 rounded-lg bg-[#B42318] px-4 text-xs font-semibold text-white hover:bg-red-800"
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
