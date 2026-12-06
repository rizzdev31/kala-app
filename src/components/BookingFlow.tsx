"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeDurationDays,
  computeDurationHours,
  formatRupiah,
  formatTanggalWIB,
  getBasecampReturnInfo,
  guaranteeTypeLabel,
  isDeliveryTimeAllowed,
  isLikelySidoarjoAddress,
  isValidIndonesianPhone,
  transitPointLabel,
  type GuaranteeOption,
  type TransitMode,
} from "@/lib/format";
import {
  AlertIcon,
  CheckIcon,
  CopyIcon,
  MinusIcon,
  PlusIcon,
  UploadIcon,
  WhatsAppIcon,
} from "./KalaIcons";

type AssetCategory =
  | "CARRIER_EIGER"
  | "CARRIER_CONSINA"
  | "SLEEPING_BAG"
  | "MATRAS"
  | "KURSI_LIPAT";

interface BundleRule {
  category: AssetCategory;
  quantity: number;
}

interface CatalogProduct {
  id: string;
  slug: string;
  name: string;
  type: "BUNDLE" | "SINGLE";
  pricePerDay: number;
  description: string | null;
  bundleRules: BundleRule[];
  maxAvailable: number;
  isAvailable: boolean;
  unavailableReason: string | null;
}

interface AvailabilityResponse {
  startDate: string;
  endDate: string;
  durationDays: number;
  categoryStock: Record<AssetCategory, number>;
  products: CatalogProduct[];
}

interface CreatedOrderResponse {
  order: {
    id: string;
    customerName: string;
    durationDays: number;
    totalAmount: number;
    amountToPay: number;
    paymentChoice: "DP_50" | "FULL_100";
  };
  whatsappMessage: string;
  whatsappUrl: string;
}

function toLocalInputValue(date: Date): string {
  const tzOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
}

function getDefaultSchedule() {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(19, 0, 0, 0);

  const end = new Date(start.getTime() + 2 * 24 * 60 * 60 * 1000);

  return {
    startStr: toLocalInputValue(start),
    endStr: toLocalInputValue(end),
  };
}

export function BookingFlow() {
  const defaults = useMemo(() => getDefaultSchedule(), []);
  const basecamp = useMemo(() => getBasecampReturnInfo(), []);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Schedule & Logistics
  const [startInput, setStartInput] = useState(defaults.startStr);
  const [endInput, setEndInput] = useState(defaults.endStr);
  const [transitPoint, setTransitPoint] =
    useState<TransitMode>("DELIVERY_SIDOARJO");
  const [guaranteeType, setGuaranteeType] = useState<GuaranteeOption>("EKTP");

  // Step 1: Customer Info
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [destination, setDestination] = useState("");

  // Step 1: Inventory & Selection
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(
    null
  );
  const [loadingStock, setLoadingStock] = useState<boolean>(true);
  const [stockError, setStockError] = useState<string | null>(null);

  const [selectedBundleId, setSelectedBundleId] = useState<string>("");
  const [singleQuantities, setSingleQuantities] = useState<
    Record<string, number>
  >({});

  // Step 2: Payment option & SOP
  const [paymentChoice, setPaymentChoice] = useState<"DP_50" | "FULL_100">(
    "DP_50"
  );
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Step 3: Proof Upload & Submit
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copiedNominal, setCopiedNominal] = useState(false);
  const [copiedWaText, setCopiedWaText] = useState(false);

  // Step 4: Success
  const [createdOrder, setCreatedOrder] =
    useState<CreatedOrderResponse | null>(null);

  // Field-level error messages (validated on blur or step submit)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [liveStatus, setLiveStatus] = useState("");

  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const startInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const addressInputRef = useRef<HTMLTextAreaElement | null>(null);
  const destinationInputRef = useRef<HTMLInputElement | null>(null);

  const parsedStart = useMemo(() => new Date(startInput), [startInput]);
  const parsedEnd = useMemo(() => new Date(endInput), [endInput]);

  const scheduleValid =
    !Number.isNaN(parsedStart.getTime()) &&
    !Number.isNaN(parsedEnd.getTime()) &&
    parsedEnd > parsedStart;

  const deliveryTimeInvalid =
    transitPoint === "DELIVERY_SIDOARJO" &&
    !Number.isNaN(parsedStart.getTime()) &&
    !isDeliveryTimeAllowed(parsedStart);

  const handleSetMaxDeliveryHour = () => {
    if (Number.isNaN(parsedStart.getTime())) return;
    const adjusted = new Date(parsedStart);
    const mins = adjusted.getHours() * 60 + adjusted.getMinutes();
    if (mins <= 4 * 60) {
      // Early morning 00:00 - 04:00 -> move to 04:05 same day
      adjusted.setHours(4, 5, 0, 0);
    } else {
      // Late evening 20:01 - 23:59 -> move to max 20:00 same day
      adjusted.setHours(20, 0, 0, 0);
    }
    handleStartInputChange(toLocalInputValue(adjusted));
  };

  const durationDays = useMemo(() => {
    if (!scheduleValid) return 0;
    return computeDurationDays(parsedStart, parsedEnd);
  }, [parsedStart, parsedEnd, scheduleValid]);

  const durationHours = useMemo(() => {
    if (!scheduleValid) return 0;
    return computeDurationHours(parsedStart, parsedEnd);
  }, [parsedStart, parsedEnd, scheduleValid]);

  const handleStartInputChange = (newStartStr: string) => {
    const prevDays = durationDays > 0 ? durationDays : 1;
    setStartInput(newStartStr);
    clearFieldError("schedule");

    const nextStart = new Date(newStartStr);
    if (!Number.isNaN(nextStart.getTime())) {
      const syncedEnd = new Date(
        nextStart.getTime() + prevDays * 24 * 60 * 60 * 1000
      );
      setEndInput(toLocalInputValue(syncedEnd));
    }
  };

  const handleSelectDurationDays = (targetDays: number) => {
    const clamped = Math.min(30, Math.max(1, targetDays));
    if (Number.isNaN(parsedStart.getTime())) return;
    const nextEnd = new Date(
      parsedStart.getTime() + clamped * 24 * 60 * 60 * 1000
    );
    setEndInput(toLocalInputValue(nextEnd));
    clearFieldError("schedule");
  };

  const fetchAvailability = useCallback(async () => {
    if (!scheduleValid) {
      setAvailability(null);
      setLoadingStock(false);
      setStockError(
        "Waktu pengembalian harus lebih akhir dari waktu pengambilan."
      );
      return;
    }

    setLoadingStock(true);
    setStockError(null);

    try {
      const qs = new URLSearchParams({
        start: parsedStart.toISOString(),
        end: parsedEnd.toISOString(),
      });
      const res = await fetch(`/api/inventory/check?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengecek ketersediaan stok.");
      }

      const typed = data as AvailabilityResponse;
      setAvailability(typed);

      // Reconcile current selections against refreshed stock
      const productMap = new Map(typed.products.map((p) => [p.id, p]));
      setSelectedBundleId((prev) => {
        if (!prev) return "";
        const bundle = productMap.get(prev);
        return bundle && bundle.isAvailable ? prev : "";
      });
      setSingleQuantities((prev) => {
        const next: Record<string, number> = {};
        for (const [pid, qty] of Object.entries(prev)) {
          const prod = productMap.get(pid);
          if (prod && prod.isAvailable && qty > 0) {
            next[pid] = Math.min(qty, prod.maxAvailable);
          }
        }
        return next;
      });
    } catch (err) {
      setStockError(
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke server stok."
      );
    } finally {
      setLoadingStock(false);
    }
  }, [parsedStart, parsedEnd, scheduleValid]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchAvailability();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchAvailability]);

  // Clean up object URL for uploaded proof preview
  useEffect(() => {
    return () => {
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    };
  }, [proofPreviewUrl]);

  // Focus step heading on step transition for screen-reader and keyboard flow
  useEffect(() => {
    if (step > 1) {
      stepHeadingRef.current?.focus();
    }
  }, [step]);

  const bundles = useMemo(
    () => availability?.products.filter((p) => p.type === "BUNDLE") ?? [],
    [availability]
  );
  const singles = useMemo(
    () => availability?.products.filter((p) => p.type === "SINGLE") ?? [],
    [availability]
  );

  // Remaining physical category pool after subtracting currently selected bundle & singles
  const remainingCategoryStock = useMemo(() => {
    const base: Record<AssetCategory, number> = {
      CARRIER_EIGER: availability?.categoryStock.CARRIER_EIGER ?? 0,
      CARRIER_CONSINA: availability?.categoryStock.CARRIER_CONSINA ?? 0,
      SLEEPING_BAG: availability?.categoryStock.SLEEPING_BAG ?? 0,
      MATRAS: availability?.categoryStock.MATRAS ?? 0,
      KURSI_LIPAT: availability?.categoryStock.KURSI_LIPAT ?? 0,
    };

    if (selectedBundleId) {
      const bundle = bundles.find((b) => b.id === selectedBundleId);
      if (bundle) {
        for (const rule of bundle.bundleRules) {
          base[rule.category] = Math.max(0, base[rule.category] - rule.quantity);
        }
      }
    }

    for (const single of singles) {
      const qty = singleQuantities[single.id] || 0;
      if (qty > 0) {
        for (const rule of single.bundleRules) {
          base[rule.category] = Math.max(
            0,
            base[rule.category] - rule.quantity * qty
          );
        }
      }
    }

    return base;
  }, [availability, bundles, singles, selectedBundleId, singleQuantities]);

  const canIncrementSingle = useCallback(
    (product: CatalogProduct) => {
      if (!product.isAvailable) return false;
      return product.bundleRules.every(
        (rule) => (remainingCategoryStock[rule.category] ?? 0) >= rule.quantity
      );
    },
    [remainingCategoryStock]
  );

  // Also check if selecting a bundle would exceed remaining pool when singles are already picked
  const isBundleSelectableWithCurrentSingles = useCallback(
    (bundle: CatalogProduct) => {
      if (!bundle.isAvailable || !availability) return false;
      // Compute stock minus singles only
      const afterSingles: Record<AssetCategory, number> = {
        ...availability.categoryStock,
      };
      for (const s of singles) {
        const qty = singleQuantities[s.id] || 0;
        if (qty > 0) {
          for (const rule of s.bundleRules) {
            afterSingles[rule.category] -= rule.quantity * qty;
          }
        }
      }
      return bundle.bundleRules.every(
        (rule) => (afterSingles[rule.category] ?? 0) >= rule.quantity
      );
    },
    [availability, singles, singleQuantities]
  );

  const selectedItems = useMemo(() => {
    const items: Array<{ product: CatalogProduct; quantity: number }> = [];
    if (selectedBundleId) {
      const b = bundles.find((item) => item.id === selectedBundleId);
      if (b) items.push({ product: b, quantity: 1 });
    }
    for (const s of singles) {
      const qty = singleQuantities[s.id] || 0;
      if (qty > 0) items.push({ product: s, quantity: qty });
    }
    return items;
  }, [selectedBundleId, bundles, singles, singleQuantities]);

  const dailyRateTotal = useMemo(
    () =>
      selectedItems.reduce(
        (sum, item) => sum + item.product.pricePerDay * item.quantity,
        0
      ),
    [selectedItems]
  );

  const totalRentalAmount = dailyRateTotal * Math.max(1, durationDays);
  const amountToPay =
    paymentChoice === "DP_50"
      ? Math.ceil(totalRentalAmount * 0.5)
      : totalRentalAmount;
  const remainingAmount = totalRentalAmount - amountToPay;

  const validateSingleField = (field: string, value: string): string => {
    if (field === "customerName") {
      if (value.trim().length < 2) return "Masukkan nama lengkap minimal 2 huruf.";
    }
    if (field === "customerPhone") {
      if (!isValidIndonesianPhone(value)) {
        return "Masukkan nomor WhatsApp aktif Indonesia (contoh: 081234567890).";
      }
    }
    if (field === "customerAddress") {
      if (value.trim().length < 5) {
        return "Masukkan alamat domisili lengkap (minimal 5 karakter).";
      }
    }
    if (field === "destination") {
      if (value.trim().length < 2) {
        return "Masukkan tujuan gunung atau basecamp pendakian.";
      }
    }
    return "";
  };

  const handleFieldBlur = (field: string, value: string) => {
    const msg = validateSingleField(field, value);
    setFieldErrors((prev) => {
      if (!msg) {
        const next = { ...prev };
        delete next[field];
        return next;
      }
      return { ...prev, [field]: msg };
    });
  };

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleProceedToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!scheduleValid) {
      errors.schedule =
        "Tanggal & jam kembali harus lebih akhir dari pengambilan.";
    } else if (deliveryTimeInvalid) {
      errors.deliveryTime =
        "Jam pengantaran maksimal pukul 20.00 WIB (20.01 - 04.00 WIB hanya pengembalian).";
    }

    const nameErr = validateSingleField("customerName", customerName);
    if (nameErr) errors.customerName = nameErr;

    const phoneErr = validateSingleField("customerPhone", customerPhone);
    if (phoneErr) errors.customerPhone = phoneErr;

    const addrErr = validateSingleField("customerAddress", customerAddress);
    if (addrErr) errors.customerAddress = addrErr;

    const destErr = validateSingleField("destination", destination);
    if (destErr) errors.destination = destErr;

    if (selectedItems.length === 0) {
      errors.items = "Pilih minimal satu paket hemat atau barang satuan.";
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      if (errors.schedule || errors.deliveryTime) startInputRef.current?.focus();
      else if (errors.customerName) nameInputRef.current?.focus();
      else if (errors.customerPhone) phoneInputRef.current?.focus();
      else if (errors.customerAddress) addressInputRef.current?.focus();
      else if (errors.destination) destinationInputRef.current?.focus();
      setLiveStatus("Mohon lengkapi data yang masih kurang pada langkah 1.");
      return;
    }

    setStep(2);
    setLiveStatus("Masuk ke Langkah 2: Rincian Biaya dan Persetujuan SOP.");
  };

  const handleProceedToStep3 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!termsAccepted) {
      setFieldErrors((prev) => ({
        ...prev,
        terms: "Centang persetujuan SOP kala.id sebelum melanjutkan ke pembayaran.",
      }));
      setLiveStatus("Centang persetujuan SOP untuk melanjutkan.");
      return;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.terms;
      return next;
    });
    setStep(3);
    setLiveStatus("Masuk ke Langkah 3: Pembayaran QRIS dan Upload Bukti.");
  };

  const handleProofChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSubmitError(null);
    if (!file) {
      setProofFile(null);
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
      setProofPreviewUrl(null);
      return;
    }

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setSubmitError("Format berkas harus JPG atau PNG.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSubmitError("Ukuran gambar maksimal 5MB.");
      return;
    }

    if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    setProofFile(file);
    setProofPreviewUrl(URL.createObjectURL(file));
  };

  const handleCopyNominal = async () => {
    try {
      await navigator.clipboard.writeText(String(amountToPay));
      setCopiedNominal(true);
      setLiveStatus(`Nominal ${formatRupiah(amountToPay)} disalin.`);
      setTimeout(() => setCopiedNominal(false), 2500);
    } catch {
      setLiveStatus("Gagal menyalin otomatis. Silakan catat nominal transfer.");
    }
  };

  const handleCopyWaText = async () => {
    if (!createdOrder) return;
    try {
      await navigator.clipboard.writeText(createdOrder.whatsappMessage);
      setCopiedWaText(true);
      setLiveStatus("Format pesan WhatsApp disalin.");
      setTimeout(() => setCopiedWaText(false), 2500);
    } catch {
      setLiveStatus("Gagal menyalin teks WhatsApp.");
    }
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!proofFile) {
      setSubmitError("Unggah gambar bukti transfer QRIS terlebih dahulu.");
      setLiveStatus("Bukti transfer QRIS wajib diunggah.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        destination: destination.trim(),
        transitPoint,
        guaranteeType,
        startDate: parsedStart.toISOString(),
        endDate: parsedEnd.toISOString(),
        paymentChoice,
        termsAccepted: true as const,
        items: selectedItems.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
        })),
      };

      const formData = new FormData();
      formData.append("payload", JSON.stringify(payload));
      formData.append("paymentProof", proofFile);

      const res = await fetch("/api/orders", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan pesanan.");
      }

      setCreatedOrder(data as CreatedOrderResponse);
      setStep(4);
      setLiveStatus(
        `Pesanan ${(data as CreatedOrderResponse).order.id} berhasil dicatat.`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan jaringan saat mengirim pesanan.";
      setSubmitError(msg);
      setLiveStatus(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetBooking = () => {
    const fresh = getDefaultSchedule();
    setStartInput(fresh.startStr);
    setEndInput(fresh.endStr);
    setSelectedBundleId("");
    setSingleQuantities({});
    setTermsAccepted(false);
    setProofFile(null);
    if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    setProofPreviewUrl(null);
    setCreatedOrder(null);
    setSubmitError(null);
    setFieldErrors({});
    setStep(1);
    void fetchAvailability();
  };

  return (
    <div className="mx-auto max-w-3xl px-4 pb-36 pt-6 sm:px-6 sm:pt-10">
      {/* Screen-reader polite announcer */}
      <div aria-live="polite" className="visually-hidden">
        {liveStatus}
      </div>

      {/* Editorial Document Title (Glass Panel) */}
      <header className="glass-panel rounded-2xl p-5 sm:p-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-bold text-[#111827]">
            Formulir Reservasi Perlengkapan
          </h1>
          <span className="font-mono-ref text-xs font-medium text-[#374151]">
            Alat Bersih, Momen Tenang
          </span>
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#374151] sm:text-base">
          Cek ketersediaan stok gudang secara langsung.{" "}
          <strong className="font-semibold text-[#111827]">
            Gratis antar ke alamat
          </strong>{" "}
          untuk wilayah Sidoarjo, atau ambil di alamat basecamp kala.id untuk
          luar Sidoarjo (tujuan Penanggungan, Arjuno, Welirang, dan Bromo).
        </p>

        {/* Progressive Step Bar */}
        {step < 4 && (
          <nav aria-label="Tahap pemesanan" className="mt-5">
            <ol className="grid grid-cols-3 gap-2 sm:gap-4">
              {[
                { num: 1, label: "Jadwal & Barang" },
                { num: 2, label: "Rincian & SOP" },
                { num: 3, label: "QRIS & Bukti" },
              ].map((s) => {
                const isActive = step === s.num;
                const isDone = step > s.num;
                return (
                  <li key={s.num}>
                    <button
                      type="button"
                      disabled={s.num > step}
                      onClick={() => {
                        if (s.num < step) setStep(s.num as 1 | 2 | 3);
                      }}
                      aria-current={isActive ? "step" : undefined}
                      className={`flex min-h-12 w-full items-center gap-2 border-b-2 px-1 py-2 text-left text-[11px] font-semibold leading-tight transition-colors sm:gap-2.5 sm:text-sm ${
                        isActive
                          ? "border-[#C83700] text-[#111827]"
                          : isDone
                            ? "border-[#1D3D2C] text-[#1D3D2C] hover:text-[#111827]"
                            : "cursor-not-allowed border-stone-400/50 text-[#374151]/75"
                      }`}
                    >
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          isActive
                            ? "bg-[#C83700] text-white"
                            : isDone
                              ? "bg-[#1D3D2C] text-white"
                              : "bg-white/60 text-[#374151]"
                        }`}
                      >
                        {isDone ? <CheckIcon className="h-3.5 w-3.5" /> : s.num}
                      </span>
                      <span>{s.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}
      </header>

      {/* ============================================================
          STEP 1: DATA DIRI, JADWAL & PEMILIHAN PRODUK
          ============================================================ */}
      {step === 1 && (
        <form
          onSubmit={handleProceedToStep2}
          noValidate
          className="mt-5 space-y-5"
        >
          {/* Section 1.1: Jadwal & Titik Serah Terima */}
          <section className="glass-panel rounded-2xl p-5 sm:p-7">
            <h2
              ref={stepHeadingRef}
              tabIndex={-1}
              className="font-bold text-[#111827] focus:outline-none"
            >
              1. Area Pengantaran, Jadwal &amp; Durasi Sewa
            </h2>

            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <fieldset>
                <legend className="text-sm font-semibold text-[#111827]">
                  Area Pengambilan / Pengantaran
                </legend>
                <div className="mt-2.5 space-y-2.5">
                  <label
                    className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl px-3.5 py-2.5 ${
                      transitPoint === "DELIVERY_SIDOARJO"
                        ? "glass-subcard-active"
                        : "glass-subcard"
                    }`}
                  >
                    <input
                      type="radio"
                      name="transitPoint"
                      value="DELIVERY_SIDOARJO"
                      checked={transitPoint === "DELIVERY_SIDOARJO"}
                      onChange={() => setTransitPoint("DELIVERY_SIDOARJO")}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#C83700]"
                    />
                    <span className="text-sm">
                      <span className="block font-semibold text-[#111827]">
                        Sekitar Sidoarjo (Gratis Antar)
                      </span>
                      <span className="block text-xs text-[#374151]">
                        Gratis diantarkan ke alamat domisili Anda di area
                        Sidoarjo sesuai jam mulai sewa.
                      </span>
                    </span>
                  </label>

                  <label
                    className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl px-3.5 py-2.5 ${
                      transitPoint === "PICKUP_BASECAMP"
                        ? "glass-subcard-active"
                        : "glass-subcard"
                    }`}
                  >
                    <input
                      type="radio"
                      name="transitPoint"
                      value="PICKUP_BASECAMP"
                      checked={transitPoint === "PICKUP_BASECAMP"}
                      onChange={() => setTransitPoint("PICKUP_BASECAMP")}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#C83700]"
                    />
                    <span className="text-sm">
                      <span className="block font-semibold text-[#111827]">
                        Luar Sidoarjo (Ambil di Alamat kala.id)
                      </span>
                      <span className="block text-xs text-[#374151]">
                        Pengambilan unit langsung di basecamp kala.id.
                      </span>
                    </span>
                  </label>
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-sm font-semibold text-[#111827]">
                  Jaminan Identitas Asli
                </legend>
                <div className="mt-2.5 space-y-2.5">
                  {(["EKTP", "SIM", "PASPOR", "KK"] as const).map((g) => (
                    <label
                      key={g}
                      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 ${
                        guaranteeType === g
                          ? "glass-subcard-active"
                          : "glass-subcard"
                      }`}
                    >
                      <input
                        type="radio"
                        name="guaranteeType"
                        value={g}
                        checked={guaranteeType === g}
                        onChange={() => setGuaranteeType(g)}
                        className="h-4 w-4 shrink-0 accent-[#C83700]"
                      />
                      <span className="text-sm font-medium text-[#111827]">
                        {guaranteeTypeLabel(g)}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="glass-subcard mt-5 rounded-xl p-4 text-xs leading-relaxed text-[#374151]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#111827]">
                  Lokasi Basecamp &amp; Titik Pengembalian Unit:
                </p>
                <a
                  href={basecamp.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center font-semibold text-[#C83700] underline underline-offset-2 hover:text-[#A62D00]"
                >
                  Buka di Google Maps
                </a>
              </div>
              <p className="mt-0.5">
                Pengambilan (luar Sidoarjo) dan seluruh pengembalian unit
                dilakukan di{" "}
                <strong className="font-medium text-[#111827]">
                  {basecamp.address}
                </strong>
                . Jam pengantaran maksimal pukul{" "}
                <strong className="font-medium text-[#111827]">20.00 WIB</strong>
                ; pukul 20.01 - 04.00 WIB hanya melayani pengembalian.
              </p>
              {basecamp.embedUrl && (
                <div className="mt-3 aspect-[16/10] w-full overflow-hidden rounded-lg border border-stone-900/12 bg-stone-200 sm:aspect-[16/9]">
                  <iframe
                    src={basecamp.embedUrl}
                    title="Peta Lokasi Basecamp dan Titik Pengembalian kala.id"
                    width="600"
                    height="450"
                    style={{ border: 0 }}
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="h-full w-full"
                  />
                </div>
              )}
            </div>

            {/* Duration Quick Picker & 24h Sync */}
            <div className="mt-6 space-y-2.5">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                <span className="text-sm font-semibold text-[#111827]">
                  Pilih Lama Sewa (Kelipatan 24 Jam)
                </span>
                <span className="text-xs text-[#4B5563]">
                  Contoh: ambil jam 19.00, kembali besok jam 19.00 = 1 Hari
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {[1, 2, 3, 4, 5].map((days) => {
                  const active =
                    durationDays === days && durationHours === days * 24;
                  return (
                    <button
                      key={days}
                      type="button"
                      onClick={() => handleSelectDurationDays(days)}
                      className={`min-h-11 w-full rounded-xl px-1 text-center text-xs font-semibold transition-colors sm:px-3 sm:text-sm ${
                        active
                          ? "bg-[#161B20] text-white shadow-sm"
                          : "glass-subcard text-[#111827]"
                      }`}
                    >
                      {days} Hari
                    </button>
                  );
                })}
              </div>

              <div className="glass-subcard flex items-center justify-between gap-3 rounded-xl px-3.5 py-2">
                <span className="text-xs font-medium text-[#374151] sm:text-sm">
                  Durasi lain (1–30 hari)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Kurangi durasi 1 hari"
                    disabled={durationDays <= 1}
                    onClick={() => handleSelectDurationDays(durationDays - 1)}
                    className="glass-subcard inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#111827] disabled:opacity-40"
                  >
                    <MinusIcon className="h-4 w-4" />
                  </button>
                  <span className="min-w-16 text-center text-sm font-bold text-[#111827] tabular-nums">
                    {durationDays > 0 ? `${durationDays} Hari` : "-"}
                  </span>
                  <button
                    type="button"
                    aria-label="Tambah durasi 1 hari"
                    disabled={durationDays >= 30}
                    onClick={() => handleSelectDurationDays(durationDays + 1)}
                    className="glass-subcard inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#111827] disabled:opacity-40"
                  >
                    <PlusIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
              <div className="flex min-w-0 flex-col">
                <label
                  htmlFor="startDate"
                  className="block text-sm font-semibold text-[#111827]"
                >
                  {transitPoint === "DELIVERY_SIDOARJO"
                    ? "Tanggal & Jam Pengantaran"
                    : "Tanggal & Jam Pengambilan"}{" "}
                  <span className="text-[#C83700]">*</span>
                </label>
                <span
                  id="startDate-hint"
                  className="mt-0.5 block text-xs text-[#4B5563]"
                >
                  {transitPoint === "DELIVERY_SIDOARJO"
                    ? "Jam antar: 04.01 - 20.00 WIB"
                    : "Mulai hitungan 24 jam di basecamp"}
                </span>
                <input
                  ref={startInputRef}
                  id="startDate"
                  name="startDate"
                  type="datetime-local"
                  required
                  value={startInput}
                  aria-invalid={deliveryTimeInvalid ? "true" : "false"}
                  aria-describedby={
                    deliveryTimeInvalid
                      ? "startDate-hint delivery-time-error"
                      : "startDate-hint"
                  }
                  onChange={(e) => handleStartInputChange(e.target.value)}
                  className={`doc-input mt-2 ${
                    deliveryTimeInvalid ? "user-invalid-fallback" : ""
                  }`}
                />
                {deliveryTimeInvalid && (
                  <div
                    id="delivery-time-error"
                    role="alert"
                    className="mt-2 rounded-lg border border-[#B42318]/30 bg-[#FEF3F2] p-2.5 text-xs text-[#B42318]"
                  >
                    <p className="flex items-start gap-1.5 font-medium">
                      <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Jam pengantaran maksimal pukul 20.00 WIB. Pukul 20.01 -
                        04.00 WIB hanya untuk pengembalian unit.
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={handleSetMaxDeliveryHour}
                      className="mt-2 inline-flex min-h-9 items-center rounded-md border border-[#B42318]/40 bg-white px-2.5 text-xs font-semibold text-[#B42318] hover:bg-red-50"
                    >
                      Atur ke jam antar terdekat
                    </button>
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-col">
                <label
                  htmlFor="endDate"
                  className="block text-sm font-semibold text-[#111827]"
                >
                  Tanggal &amp; Jam Pengembalian{" "}
                  <span className="text-[#C83700]">*</span>
                </label>
                <span
                  id="endDate-hint"
                  className="mt-0.5 block text-xs text-[#4B5563]"
                >
                  Otomatis {durationDays || 1} &times; 24 jam (kembali di
                  basecamp)
                </span>
                <input
                  id="endDate"
                  name="endDate"
                  type="datetime-local"
                  required
                  value={endInput}
                  aria-describedby="endDate-hint"
                  onChange={(e) => {
                    setEndInput(e.target.value);
                    clearFieldError("schedule");
                  }}
                  className="doc-input mt-2"
                />
              </div>
            </div>

            <div className="glass-subcard mt-4 rounded-xl px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-sm font-bold text-[#111827] tabular-nums">
                  {scheduleValid
                    ? `Durasi: ${durationDays} Hari (${durationHours} jam${
                        durationHours !== durationDays * 24
                          ? ", pembulatan per 24 jam"
                          : ""
                      })`
                    : "Jadwal belum valid"}
                </p>
                {scheduleValid ? (
                  <p className="text-xs leading-relaxed text-[#4B5563]">
                    <span className="whitespace-nowrap">
                      {formatTanggalWIB(parsedStart)}
                    </span>{" "}
                    &ndash;{" "}
                    <span className="whitespace-nowrap">
                      {formatTanggalWIB(parsedEnd)}
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-[#4B5563]">
                    Pastikan waktu kembali setelah waktu ambil/antar.
                  </p>
                )}
              </div>
            </div>

            {fieldErrors.schedule && (
              <p
                role="alert"
                className="mt-2 flex items-center gap-1.5 text-sm font-medium text-[#B42318]"
              >
                <AlertIcon className="h-4 w-4 shrink-0" />
                <span>{fieldErrors.schedule}</span>
              </p>
            )}
          </section>

          {/* Section 1.2: Data Pemesan */}
          <section className="glass-panel rounded-2xl p-5 sm:p-7">
            <h2 className="font-bold text-[#111827]">2. Data Pemesan</h2>

            <div className="mt-5 space-y-5">
              <div>
                <label
                  htmlFor="customerName"
                  className="block text-sm font-semibold text-[#111827]"
                >
                  Nama Lengkap (sesuai KTP/SIM){" "}
                  <span className="text-[#C83700]">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="customerName"
                  name="customerName"
                  type="text"
                  required
                  autoComplete="name"
                  enterKeyHint="next"
                  placeholder="Nama lengkap pemesan"
                  value={customerName}
                  aria-invalid={fieldErrors.customerName ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.customerName ? "customerName-error" : undefined
                  }
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    clearFieldError("customerName");
                  }}
                  onBlur={(e) => handleFieldBlur("customerName", e.target.value)}
                  className={`doc-input mt-1.5 ${
                    fieldErrors.customerName ? "user-invalid-fallback" : ""
                  }`}
                />
                {fieldErrors.customerName && (
                  <p
                    id="customerName-error"
                    className="mt-1.5 flex items-center gap-1.5 text-sm text-[#B42318]"
                  >
                    <AlertIcon className="h-4 w-4 shrink-0" />
                    <span>{fieldErrors.customerName}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="customerPhone"
                    className="block text-sm font-semibold text-[#111827]"
                  >
                    Nomor WhatsApp Aktif{" "}
                    <span className="text-[#C83700]">*</span>
                  </label>
                  <span
                    id="customerPhone-hint"
                    className="mt-0.5 block text-xs text-[#4B5563]"
                  >
                    Format 08xx atau 628xx untuk konfirmasi
                  </span>
                  <input
                    ref={phoneInputRef}
                    id="customerPhone"
                    name="customerPhone"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    enterKeyHint="next"
                    placeholder="08xxxxxxxxxx"
                    value={customerPhone}
                    aria-invalid={fieldErrors.customerPhone ? "true" : "false"}
                    aria-describedby={
                      fieldErrors.customerPhone
                        ? "customerPhone-hint customerPhone-error"
                        : "customerPhone-hint"
                    }
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      clearFieldError("customerPhone");
                    }}
                    onBlur={(e) =>
                      handleFieldBlur("customerPhone", e.target.value)
                    }
                    className={`doc-input mt-1.5 ${
                      fieldErrors.customerPhone ? "user-invalid-fallback" : ""
                    }`}
                  />
                  {fieldErrors.customerPhone && (
                    <p
                      id="customerPhone-error"
                      className="mt-1.5 flex items-center gap-1.5 text-sm text-[#B42318]"
                    >
                      <AlertIcon className="h-4 w-4 shrink-0" />
                      <span>{fieldErrors.customerPhone}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="destination"
                    className="block text-sm font-semibold text-[#111827]"
                  >
                    Tujuan Pendakian <span className="text-[#C83700]">*</span>
                  </label>
                  <span
                    id="destination-hint"
                    className="mt-0.5 block text-xs text-[#4B5563]"
                  >
                    Contoh: Penanggungan via Tamiajeng, Welirang
                  </span>
                  <input
                    ref={destinationInputRef}
                    id="destination"
                    name="destination"
                    type="text"
                    required
                    enterKeyHint="next"
                    placeholder="Nama gunung / jalur basecamp"
                    value={destination}
                    aria-invalid={fieldErrors.destination ? "true" : "false"}
                    aria-describedby={
                      fieldErrors.destination
                        ? "destination-hint destination-error"
                        : "destination-hint"
                    }
                    onChange={(e) => {
                      setDestination(e.target.value);
                      clearFieldError("destination");
                    }}
                    onBlur={(e) =>
                      handleFieldBlur("destination", e.target.value)
                    }
                    className={`doc-input mt-1.5 ${
                      fieldErrors.destination ? "user-invalid-fallback" : ""
                    }`}
                  />
                  {fieldErrors.destination && (
                    <p
                      id="destination-error"
                      className="mt-1.5 flex items-center gap-1.5 text-sm text-[#B42318]"
                    >
                      <AlertIcon className="h-4 w-4 shrink-0" />
                      <span>{fieldErrors.destination}</span>
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="customerAddress"
                  className="block text-sm font-semibold text-[#111827]"
                >
                  Alamat Domisili{" "}
                  {transitPoint === "DELIVERY_SIDOARJO"
                    ? "(Alamat Pengantaran)"
                    : ""}{" "}
                  <span className="text-[#C83700]">*</span>
                </label>
                <span
                  id="customerAddress-hint"
                  className="mt-0.5 block text-xs text-[#4B5563]"
                >
                  {transitPoint === "DELIVERY_SIDOARJO"
                    ? "Pastikan alamat lengkap berada di area Kabupaten Sidoarjo untuk layanan gratis antar."
                    : "Masukkan alamat domisili lengkap sesuai identitas."}
                </span>
                <textarea
                  ref={addressInputRef}
                  id="customerAddress"
                  name="customerAddress"
                  rows={2}
                  required
                  autoComplete="street-address"
                  placeholder="Nama jalan, nomor rumah, kecamatan, kota/kabupaten"
                  value={customerAddress}
                  aria-invalid={fieldErrors.customerAddress ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.customerAddress
                      ? "customerAddress-hint customerAddress-error"
                      : "customerAddress-hint"
                  }
                  onChange={(e) => {
                    setCustomerAddress(e.target.value);
                    clearFieldError("customerAddress");
                  }}
                  onBlur={(e) =>
                    handleFieldBlur("customerAddress", e.target.value)
                  }
                  className={`doc-input mt-1.5 min-h-20 resize-y ${
                    fieldErrors.customerAddress ? "user-invalid-fallback" : ""
                  }`}
                />
                {transitPoint === "PICKUP_BASECAMP" &&
                  isLikelySidoarjoAddress(customerAddress) && (
                    <p className="mt-1.5 text-xs text-[#244A36]">
                      Alamat Anda terdeteksi di wilayah Sidoarjo.{" "}
                      <button
                        type="button"
                        onClick={() => setTransitPoint("DELIVERY_SIDOARJO")}
                        className="font-semibold underline underline-offset-2 hover:text-[#111827]"
                      >
                        Gunakan Gratis Antar Sidoarjo
                      </button>
                    </p>
                  )}
                {fieldErrors.customerAddress && (
                  <p
                    id="customerAddress-error"
                    className="mt-1.5 flex items-center gap-1.5 text-sm text-[#B42318]"
                  >
                    <AlertIcon className="h-4 w-4 shrink-0" />
                    <span>{fieldErrors.customerAddress}</span>
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Section 1.3: Pemilihan Produk (Real-time Availability) */}
          <section className="glass-panel rounded-2xl p-5 sm:p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-bold text-[#111827]">
                3. Pilih Paket atau Barang Satuan
              </h2>
              <span className="text-xs font-medium text-[#4B5563]">
                {loadingStock
                  ? "Memeriksa stok gudang..."
                  : scheduleValid
                    ? "Stok riil terhitung otomatis"
                    : "Atur jadwal terlebih dahulu"}
              </span>
            </div>

            {/* Loading state (R-27) */}
            {loadingStock && (
              <div
                role="status"
                className="mt-4 rounded-lg border border-stone-900/15 bg-white/70 px-4 py-5 text-sm text-[#4B5563]"
              >
                Memeriksa ketersediaan unit fisik pada rentang tanggal yang
                Anda pilih...
              </div>
            )}

            {/* Error state (R-27) */}
            {!loadingStock && stockError && (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#B42318]/30 bg-[#FEF3F2] px-4 py-4 text-sm text-[#B42318]"
              >
                <div className="flex items-center gap-2">
                  <AlertIcon className="h-4 w-4 shrink-0" />
                  <span>{stockError}</span>
                </div>
                {scheduleValid && (
                  <button
                    type="button"
                    onClick={() => void fetchAvailability()}
                    className="min-h-11 rounded-lg border border-[#B42318]/40 bg-white px-3.5 text-xs font-semibold text-[#B42318] hover:bg-red-50"
                  >
                    Coba Muat Ulang Stok
                  </button>
                )}
              </div>
            )}

            {/* Loaded Product List (Document Rows, No Card Stacking) */}
            {!loadingStock && !stockError && availability && (
              <div className="mt-5 space-y-7">
                {/* Empty catalog state (R-27) */}
                {availability.products.length === 0 ? (
                  <div className="rounded-lg border border-stone-900/15 bg-white px-4 py-6 text-center text-sm text-[#4B5563]">
                    Belum ada produk aktif pada katalog saat ini. Silakan
                    hubungi admin pos transit.
                  </div>
                ) : (
                  <>
                    {/* Paket Hemat */}
                    <div>
                      <div className="flex items-center justify-between border-b border-stone-900/20 pb-2">
                        <h3 className="text-sm font-bold text-[#111827]">
                          Paket Hemat (Opsional, pilih satu)
                        </h3>
                        {selectedBundleId && (
                          <button
                            type="button"
                            onClick={() => setSelectedBundleId("")}
                            className="min-h-9 px-2 text-xs font-semibold text-[#C83700] underline underline-offset-2 hover:text-[#A62D00]"
                          >
                            Batalkan pilihan paket
                          </button>
                        )}
                      </div>

                      <div className="divide-y divide-stone-900/10">
                        {bundles.map((bundle) => {
                          const selectable =
                            isBundleSelectableWithCurrentSingles(bundle);
                          const isChecked = selectedBundleId === bundle.id;

                          return (
                            <label
                              key={bundle.id}
                              className={`flex min-h-16 flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center ${
                                selectable
                                  ? "cursor-pointer hover:bg-stone-900/[0.02]"
                                  : "cursor-not-allowed opacity-60"
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <input
                                  type="radio"
                                  name="selectedBundle"
                                  value={bundle.id}
                                  disabled={!selectable && !isChecked}
                                  checked={isChecked}
                                  onChange={() => {
                                    setSelectedBundleId(bundle.id);
                                    clearFieldError("items");
                                  }}
                                  className="mt-1 h-4 w-4 shrink-0 accent-[#C83700]"
                                />
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-[#111827] sm:text-base">
                                      {bundle.name}
                                    </span>
                                    {!bundle.isAvailable && (
                                      <span className="text-xs font-semibold text-[#B42318]">
                                        [{bundle.unavailableReason}]
                                      </span>
                                    )}
                                    {bundle.isAvailable && !selectable && (
                                      <span className="text-xs font-medium text-[#4B5563]">
                                        [Komponen dipakai barang satuan di bawah]
                                      </span>
                                    )}
                                  </div>
                                  {bundle.description && (
                                    <p className="mt-0.5 text-xs text-[#4B5563] sm:text-sm">
                                      {bundle.description}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="pl-7 text-left sm:pl-0 sm:text-right">
                                <span className="text-sm font-bold text-[#111827] tabular-nums">
                                  {formatRupiah(bundle.pricePerDay)}
                                </span>
                                <span className="text-xs text-[#4B5563]">
                                  {" "}
                                  / hari
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Barang Satuan */}
                    <div>
                      <div className="border-b border-stone-900/20 pb-2">
                        <h3 className="text-sm font-bold text-[#111827]">
                          Barang Satuan (Tambahan atau sewa terpisah)
                        </h3>
                      </div>

                      <div className="divide-y divide-stone-900/10">
                        {singles.map((single) => {
                          const qty = singleQuantities[single.id] || 0;
                          const canAdd = canIncrementSingle(single);
                          const rule = single.bundleRules[0];
                          const remainingForItem = rule
                            ? Math.floor(
                                (remainingCategoryStock[rule.category] ?? 0) /
                                  rule.quantity
                              )
                            : 0;

                          return (
                            <div
                              key={single.id}
                              className={`flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center ${
                                !single.isAvailable && qty === 0
                                  ? "opacity-60"
                                  : ""
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold text-[#111827] sm:text-base">
                                    {single.name}
                                  </span>
                                  {!single.isAvailable ? (
                                    <span className="text-xs font-semibold text-[#B42318]">
                                      [{single.unavailableReason || "Habis"}]
                                    </span>
                                  ) : (
                                    <span className="text-xs font-medium text-[#244A36]">
                                      Tersedia {remainingForItem} unit lagi
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-xs text-[#4B5563]">
                                  {formatRupiah(single.pricePerDay)} / hari
                                  {single.description
                                    ? ` · ${single.description}`
                                    : ""}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 self-start sm:self-center">
                                <button
                                  type="button"
                                  disabled={qty <= 0}
                                  aria-label={`Kurangi jumlah ${single.name}`}
                                  onClick={() => {
                                    setSingleQuantities((prev) => ({
                                      ...prev,
                                      [single.id]: Math.max(0, qty - 1),
                                    }));
                                  }}
                                  className="glass-subcard inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#111827] disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <MinusIcon className="h-4 w-4" />
                                </button>
                                <span
                                  className="w-8 text-center text-sm font-bold text-[#111827] tabular-nums"
                                  aria-live="polite"
                                >
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  disabled={!canAdd}
                                  aria-label={`Tambah jumlah ${single.name}`}
                                  onClick={() => {
                                    setSingleQuantities((prev) => ({
                                      ...prev,
                                      [single.id]: qty + 1,
                                    }));
                                    clearFieldError("items");
                                  }}
                                  className="glass-subcard inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#111827] disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <PlusIcon className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {fieldErrors.items && (
              <p
                role="alert"
                className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-[#B42318]"
              >
                <AlertIcon className="h-4 w-4 shrink-0" />
                <span>{fieldErrors.items}</span>
              </p>
            )}
          </section>

          {/* Sticky Glassmorphic Checkout Summary Bar */}
          <div className="fixed inset-x-0 bottom-0 z-20 glass-dock px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#4B5563]">
                  {selectedItems.length > 0
                    ? `${selectedItems.reduce((a, b) => a + b.quantity, 0)} item · ${durationDays} hari`
                    : "Belum ada item dipilih"}
                </p>
                <p className="truncate text-base font-bold text-[#111827] tabular-nums sm:text-lg">
                  {selectedItems.length > 0
                    ? `Total ${formatRupiah(totalRentalAmount)}`
                    : "Rp 0"}
                </p>
              </div>

              <button
                type="submit"
                className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-lg bg-[#C83700] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#A62D00]"
              >
                Lanjut ke Rincian Biaya
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ============================================================
          STEP 2: RINCIAN BIAYA & KETENTUAN SOP
          ============================================================ */}
      {step === 2 && (
        <form onSubmit={handleProceedToStep3} className="mt-5 space-y-5">
          <section className="glass-panel rounded-2xl p-5 sm:p-7">
            <h2
              ref={stepHeadingRef}
              tabIndex={-1}
              className="font-bold text-[#111827] focus:outline-none"
            >
              Rincian Dokumen Sewa
            </h2>

            {/* Clean Document Ledger (no cards) */}
            <dl className="mt-5 divide-y divide-stone-900/10 border-y border-stone-900/15 text-sm">
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">Nama Pemesan</dt>
                <dd className="font-semibold text-[#111827] sm:col-span-2">
                  {customerName} ({customerPhone})
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">Tujuan Pendakian</dt>
                <dd className="text-[#111827] sm:col-span-2">{destination}</dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">Alamat Penyewa</dt>
                <dd className="text-[#111827] sm:col-span-2">
                  {customerAddress}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">
                  Pengambilan / Antar
                </dt>
                <dd className="font-semibold text-[#111827] sm:col-span-2">
                  {transitPointLabel(transitPoint)}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">
                  Titik Pengembalian
                </dt>
                <dd className="text-[#111827] sm:col-span-2">
                  <span>{basecamp.address}</span>
                  {basecamp.mapsUrl && (
                    <>
                      {" "}
                      <a
                        href={basecamp.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#C83700] underline underline-offset-2"
                      >
                        (Buka Google Maps)
                      </a>
                    </>
                  )}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">Jaminan Identitas</dt>
                <dd className="text-[#111827] sm:col-span-2">
                  {guaranteeTypeLabel(guaranteeType)}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">Barang Disewa</dt>
                <dd className="font-semibold text-[#111827] sm:col-span-2">
                  {selectedItems
                    .map((i) => `${i.product.name} (${i.quantity}x)`)
                    .join(", ")}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">
                  {transitPoint === "DELIVERY_SIDOARJO"
                    ? "Jadwal Pengantaran"
                    : "Jadwal Pengambilan"}
                </dt>
                <dd className="text-[#111827] sm:col-span-2">
                  {formatTanggalWIB(parsedStart)}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">
                  Batas Pengembalian
                </dt>
                <dd className="text-[#111827] sm:col-span-2">
                  {formatTanggalWIB(parsedEnd)}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">Durasi Sewa</dt>
                <dd className="font-semibold text-[#111827] tabular-nums sm:col-span-2">
                  {durationDays} Hari ({durationHours} jam)
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
                <dt className="font-medium text-[#4B5563]">Tarif Harian</dt>
                <dd className="text-[#111827] tabular-nums sm:col-span-2">
                  {formatRupiah(dailyRateTotal)} / hari
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 bg-stone-900/[0.03] px-2 py-3.5 sm:grid-cols-3">
                <dt className="font-bold text-[#111827]">Total Biaya Sewa</dt>
                <dd className="text-base font-bold text-[#111827] tabular-nums sm:col-span-2">
                  {formatRupiah(totalRentalAmount)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="glass-panel rounded-2xl p-5 sm:p-7">
            <fieldset>
              <legend className="text-base font-bold text-[#111827]">
                Pilihan Pembayaran Awal (QRIS)
              </legend>
              <div className="mt-4 space-y-3">
                <label
                  className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-xl p-4 ${
                    paymentChoice === "DP_50"
                      ? "glass-subcard-active"
                      : "glass-subcard"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentChoice"
                    value="DP_50"
                    checked={paymentChoice === "DP_50"}
                    onChange={() => setPaymentChoice("DP_50")}
                    className="mt-1 h-4 w-4 accent-[#C83700]"
                  />
                  <div>
                    <span className="block text-sm font-bold text-[#111827] tabular-nums">
                      Bayar DP 50% Sekarang (
                      {formatRupiah(Math.ceil(totalRentalAmount * 0.5))})
                    </span>
                    <span className="mt-0.5 block text-xs text-[#374151] tabular-nums">
                      Sisa 50% (
                      {formatRupiah(
                        totalRentalAmount - Math.ceil(totalRentalAmount * 0.5)
                      )}
                      ) dilunasi saat serah terima unit.
                    </span>
                  </div>
                </label>

                <label
                  className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-xl p-4 ${
                    paymentChoice === "FULL_100"
                      ? "glass-subcard-active"
                      : "glass-subcard"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentChoice"
                    value="FULL_100"
                    checked={paymentChoice === "FULL_100"}
                    onChange={() => setPaymentChoice("FULL_100")}
                    className="mt-1 h-4 w-4 accent-[#C83700]"
                  />
                  <div>
                    <span className="block text-sm font-bold text-[#111827] tabular-nums">
                      Bayar Lunas 100% Sekarang (
                      {formatRupiah(totalRentalAmount)})
                    </span>
                    <span className="mt-0.5 block text-xs text-[#374151]">
                      Tinggal serah terima alat &amp; titip jaminan identitas.
                    </span>
                  </div>
                </label>
              </div>
            </fieldset>
          </section>

          <section className="glass-panel rounded-2xl p-5 sm:p-7">
            <h3 className="text-base font-bold text-[#111827]">
              Ketentuan &amp; SOP Penyewaan kala.id
            </h3>
            <ol className="mt-4 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-[#111827]">
              <li>
                <strong>Jaminan Wajib:</strong> Wajib menitipkan fisik e-KTP /
                SIM / Paspor / Kartu Keluarga (KK) asli atas nama pemesan
                selama masa peminjaman.
              </li>
              <li>
                <strong>Higienitas Khusus:</strong> Sleeping bag{" "}
                <strong>dilarang dicuci sendiri</strong> oleh penyewa demi
                menjaga kualitas isi polar. Sanitasi dan pencucian dilakukan
                oleh tim kala.id.
              </li>
              <li>
                <strong>Pemeriksaan Fisik Bersama:</strong> Pengecekan ritsleting
                (zipper), buckle, dan jahitan dilakukan bersama sebelum barang
                dibawa.
              </li>
              <li>
                <strong>Keterlambatan:</strong> Toleransi keterlambatan maksimal
                2 jam dengan konfirmasi awal. Melebihi batas dikenakan denda
                Rp10.000/jam.
              </li>
            </ol>

            <label
              className={`mt-5 flex min-h-12 cursor-pointer items-start gap-3 rounded-xl p-3.5 ${
                termsAccepted ? "glass-subcard-active" : "glass-subcard"
              }`}
            >
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => {
                  setTermsAccepted(e.target.checked);
                  if (e.target.checked) clearFieldError("terms");
                }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#C83700]"
              />
              <span className="text-sm font-medium text-[#111827]">
                Saya telah membaca, memahami, dan menyetujui seluruh ketentuan
                &amp; SOP sewa kala.id di atas.
              </span>
            </label>

            {fieldErrors.terms && (
              <p
                role="alert"
                className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-[#B42318]"
              >
                <AlertIcon className="h-4 w-4 shrink-0" />
                <span>{fieldErrors.terms}</span>
              </p>
            )}
          </section>

          <div className="fixed inset-x-0 bottom-0 z-20 glass-dock px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="glass-subcard inline-flex min-h-12 items-center justify-center rounded-lg px-4 text-sm font-semibold text-[#111827]"
              >
                Kembali
              </button>
              <button
                type="submit"
                className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#C83700] px-5 text-sm font-semibold text-white hover:bg-[#A62D00]"
              >
                Lanjut ke Pembayaran QRIS
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ============================================================
          STEP 3: PEMBAYARAN QRIS & BUKTI TRANSFER
          ============================================================ */}
      {step === 3 && (
        <form onSubmit={handleFinalSubmit} className="space-y-6 pt-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              ref={stepHeadingRef}
              tabIndex={-1}
              className="font-bold text-[#111827] focus:outline-none"
            >
              Pembayaran QRIS &amp; Unggah Bukti
            </h2>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-11 px-2 text-sm font-semibold text-[#4B5563] underline underline-offset-4 hover:text-[#111827]"
            >
              Ubah rincian
            </button>
          </div>

          {/* Focal Glassmorphic Payment Sheet */}
          <div className="glass-panel rounded-2xl p-5 sm:p-7">
            <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-2">
              <div className="flex flex-col items-center rounded-xl bg-white p-4 border border-stone-900/10">
                <img
                  src="/images/qris-kala.jpg"
                  alt="QRIS resmi pembayaran kala.id"
                  width={360}
                  height={440}
                  className="aspect-[9/11] w-full max-w-[260px] rounded-md object-contain"
                />
                <p className="mt-2.5 text-center text-xs text-[#4B5563]">
                  Dapat dipindai via BCA, Mandiri, BRI, GoPay, OVO, Dana, dan
                  seluruh aplikasi berlogo QRIS.
                </p>
              </div>

              <div className="space-y-5">
                <div className="border-b border-stone-900/12 pb-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                    Nominal Transfer (
                    {paymentChoice === "DP_50" ? "DP 50%" : "Lunas 100%"})
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#111827] tabular-nums sm:text-3xl">
                    {formatRupiah(amountToPay)}
                  </p>
                  {remainingAmount > 0 && (
                    <p className="mt-1 text-xs text-[#4B5563] tabular-nums">
                      Sisa pelunasan saat ambil alat:{" "}
                      {formatRupiah(remainingAmount)}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyNominal()}
                    className="glass-subcard mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold text-[#111827]"
                  >
                    <CopyIcon className="h-4 w-4" />
                    <span>
                      {copiedNominal ? "Nominal Tersalin" : "Salin Nominal"}
                    </span>
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="paymentProof"
                    className="block text-sm font-semibold text-[#111827]"
                  >
                    Unggah Bukti Transfer <span className="text-[#C83700]">*</span>
                  </label>
                  <span
                    id="proof-hint"
                    className="mt-0.5 block text-xs text-[#4B5563]"
                  >
                    Format .jpg, .jpeg, atau .png (maksimal 5MB)
                  </span>

                  <label
                    htmlFor="paymentProof"
                    className="glass-subcard mt-2.5 flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-dashed px-4 py-4 text-center hover:border-[#C83700]"
                  >
                    <UploadIcon className="h-5 w-5 text-[#C83700]" />
                    <span className="text-sm font-semibold text-[#111827]">
                      {proofFile
                        ? proofFile.name
                        : "Pilih gambar bukti pembayaran"}
                    </span>
                    <input
                      id="paymentProof"
                      name="paymentProof"
                      type="file"
                      accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                      aria-describedby="proof-hint"
                      onChange={handleProofChange}
                      className="visually-hidden"
                    />
                  </label>

                  {proofPreviewUrl && (
                    <div className="mt-3 flex items-center gap-3 rounded-lg border border-stone-900/15 bg-white p-2.5">
                      <img
                        src={proofPreviewUrl}
                        alt="Pratinjau bukti transfer"
                        className="h-16 w-16 rounded object-cover"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="truncate font-semibold text-[#111827]">
                          {proofFile?.name}
                        </p>
                        <p className="text-[#244A36]">Siap dikirim</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mt-5 flex items-center gap-2 rounded-lg border border-[#B42318]/30 bg-[#FEF3F2] px-4 py-3 text-sm font-medium text-[#B42318]"
              >
                <AlertIcon className="h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-stone-900/12 pt-5 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={submitting}
                className="glass-subcard inline-flex min-h-12 items-center justify-center rounded-lg px-5 text-sm font-semibold text-[#111827] disabled:opacity-50"
              >
                Kembali ke Rincian
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#C83700] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#A62D00] disabled:cursor-wait disabled:opacity-70"
              >
                {submitting
                  ? "Menyimpan Pesanan..."
                  : "Kirim Bukti Pembayaran & Simpan Pesanan"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ============================================================
          STEP 4: LAYAR SUKSES & KONFIRMASI WHATSAPP
          ============================================================ */}
      {step === 4 && createdOrder && (
        <section className="pt-5">
          <div className="glass-panel rounded-2xl p-6 sm:p-8">
            <div className="flex items-start gap-3 border-b border-stone-900/12 pb-5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#244A36] text-white">
                <CheckIcon className="h-5 w-5" />
              </span>
              <div>
                <h2
                  ref={stepHeadingRef}
                  tabIndex={-1}
                  className="font-bold text-[#111827] focus:outline-none"
                >
                  Pesanan Anda Berhasil Dicatat
                </h2>
                <p className="font-mono-ref mt-1 text-sm font-semibold text-[#244A36]">
                  ID: {createdOrder.order.id}
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#111827]">
              Bukti pembayaran Anda sedang menunggu verifikasi admin. Layanan
              pengambilan/pengantaran tercatat sebagai{" "}
              <strong>{transitPointLabel(transitPoint)}</strong>, dan
              pengembalian unit dilakukan di{" "}
              <strong>{basecamp.address}</strong>. Silakan kirimkan konfirmasi
              ke WhatsApp admin melalui tombol di bawah ini.
            </p>
            {basecamp.mapsUrl && (
              <p className="mt-2 text-xs">
                <a
                  href={basecamp.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#C83700] underline underline-offset-2"
                >
                  Lihat Lokasi Pengembalian di Google Maps
                </a>
              </p>
            )}

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <a
                href={createdOrder.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#244A36] px-5 text-sm font-semibold text-white hover:bg-[#1b3829]"
              >
                <WhatsAppIcon className="h-4 w-4" />
                <span>Konfirmasi ke WhatsApp Admin</span>
              </a>

              <button
                type="button"
                onClick={() => void handleCopyWaText()}
                className="glass-subcard inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-[#111827]"
              >
                <CopyIcon className="h-4 w-4" />
                <span>
                  {copiedWaText ? "Format Pesan Tersalin" : "Salin Teks WhatsApp"}
                </span>
              </button>
            </div>

            <pre className="glass-subcard mt-5 overflow-x-auto rounded-xl p-4 text-xs leading-relaxed text-[#111827] whitespace-pre-wrap">
              {createdOrder.whatsappMessage}
            </pre>

            <div className="mt-6 border-t border-stone-900/12 pt-5">
              <button
                type="button"
                onClick={handleResetBooking}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-[#C83700] underline underline-offset-4 hover:text-[#A62D00]"
              >
                Buat pemesanan baru
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
