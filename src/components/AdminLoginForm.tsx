"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertIcon, EyeIcon } from "./KalaIcons";

export function AdminLoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError("Masukkan username dan password admin.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Login gagal.");
      }

      router.push("/admin/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi gangguan koneksi."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-5rem)] max-w-md items-center px-4 py-10">
      <div className="glass-panel w-full rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-3 border-b border-stone-900/12 pb-5">
          <img
            src="/images/logo-kala-mark.png"
            alt="Logo kala.id"
            width={40}
            height={40}
            className="h-10 w-auto shrink-0 object-contain"
          />
          <div>
            <h1 className="text-xl font-bold text-[#111827]">
              Masuk Backoffice Admin
            </h1>
            <p className="text-xs text-[#4B5563]">
              Verifikasi pembayaran, serah terima, dan stok gudang kala.id
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
          <div>
            <label
              htmlFor="admin-username"
              className="block text-sm font-semibold text-[#111827]"
            >
              Username
            </label>
            <input
              id="admin-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username admin"
              className="doc-input mt-1.5"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="admin-password"
                className="block text-sm font-semibold text-[#111827]"
              >
                Password
              </label>
              <button
                type="button"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="inline-flex min-h-9 items-center gap-1.5 px-1.5 text-xs font-semibold text-[#4B5563] hover:text-[#111827]"
              >
                <EyeIcon className="h-3.5 w-3.5" />
                <span>{showPassword ? "Sembunyikan" : "Tampilkan"}</span>
              </button>
            </div>
            <input
              id="admin-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password"
              className="doc-input mt-1.5"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[#B42318]/30 bg-[#FEF3F2] px-3.5 py-2.5 text-sm font-medium text-[#B42318]"
            >
              <AlertIcon className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#161B20] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#2a323b] disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? "Memeriksa Akun..." : "Masuk ke Dashboard"}
          </button>
        </form>
      </div>
    </div>
  );
}
