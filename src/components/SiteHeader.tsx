"use client";

import React from "react";
import Link from "next/link";
import { MenuIcon } from "./KalaIcons";

interface SiteHeaderProps {
  currentPath: "booking" | "admin-login" | "admin-dashboard";
  adminUsername?: string;
  onAdminLogout?: () => void;
}

export function SiteHeader({
  currentPath,
  adminUsername,
  onAdminLogout,
}: SiteHeaderProps) {
  const isPublicBooking = currentPath === "booking";

  return (
    <header className="sticky top-0 z-30 glass-header">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg focus-visible:outline-offset-4"
          aria-label="Beranda kala.id Penyewaan Outdoor"
        >
          <img
            src="/images/logo-kala-mark.png"
            alt="Logo kala.id"
            width={40}
            height={40}
            className="h-9 w-auto shrink-0 object-contain"
          />
          <span className="flex flex-col leading-tight">
            <span className="text-base font-bold tracking-tight text-[#111827]">
              kala.id
            </span>
            <span className="text-xs text-[#4B5563]">
              Sidoarjo &middot; Sewa Outdoor
            </span>
          </span>
        </Link>

        {isPublicBooking ? (
          <p className="text-right text-xs font-semibold leading-tight text-[#244A36] sm:text-sm">
            Gratis Antar
            <span className="block text-[11px] font-medium text-[#4B5563] sm:inline sm:text-sm">
              {" "}
              Sidoarjo
            </span>
          </p>
        ) : (
          <nav aria-label="Navigasi admin" className="flex items-center gap-2">
            {/* Desktop inline links */}
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-lg border border-stone-900/20 bg-white/80 px-3.5 text-sm font-semibold text-[#111827] transition-colors hover:bg-white"
              >
                Lihat Form Publik
              </Link>
              {currentPath === "admin-dashboard" && (
                <>
                  <span className="px-2 text-xs font-medium text-[#4B5563]">
                    Masuk sebagai {adminUsername || "Admin"}
                  </span>
                  {onAdminLogout && (
                    <button
                      type="button"
                      onClick={onAdminLogout}
                      className="inline-flex min-h-11 items-center rounded-lg border border-stone-900/20 bg-white px-3.5 text-sm font-semibold text-[#111827] hover:bg-stone-100"
                    >
                      Keluar
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Mobile popover menu button */}
            <div className="sm:hidden">
              <button
                type="button"
                popoverTarget="mobile-nav-menu"
                popoverTargetAction="toggle"
                aria-controls="mobile-nav-menu"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-stone-900/20 bg-white px-3 text-sm font-semibold text-[#111827]"
              >
                <MenuIcon className="h-4 w-4" />
                <span>Menu</span>
              </button>
              <div
                id="mobile-nav-menu"
                popover="auto"
                className="fixed inset-x-4 top-16 ml-auto w-60 rounded-xl border border-stone-900/15 bg-[#FAF9F5] p-2 shadow-xl"
              >
                <ul className="flex flex-col gap-1">
                  <li>
                    <Link
                      href="/"
                      className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-[#111827] hover:bg-stone-200/60"
                    >
                      Lihat Form Publik
                    </Link>
                  </li>
                  {currentPath === "admin-dashboard" && onAdminLogout && (
                    <li>
                      <button
                        type="button"
                        onClick={onAdminLogout}
                        className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-[#B42318] hover:bg-red-50"
                      >
                        Keluar ({adminUsername || "Admin"})
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
