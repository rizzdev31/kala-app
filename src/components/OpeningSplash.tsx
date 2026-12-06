"use client";

import React, { useEffect, useState } from "react";

export function OpeningSplash() {
  const [phase, setPhase] = useState<"visible" | "fading" | "done">("visible");

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      setPhase("done");
      return;
    }

    const fadeTimer = setTimeout(() => setPhase("fading"), 1050);
    const doneTimer = setTimeout(() => setPhase("done"), 1480);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      data-testid="kala-opening-splash"
      aria-hidden="true"
      onClick={() => setPhase("done")}
      className={`fixed inset-0 z-50 flex items-center justify-center px-6 transition-opacity duration-400 ${
        phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{
        background:
          "linear-gradient(155deg, rgba(215, 226, 219, 0.96) 0%, rgba(231, 236, 233, 0.96) 46%, rgba(211, 223, 228, 0.96) 100%)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
      }}
    >
      <div className="glass-panel flex w-full max-w-xs flex-col items-center rounded-2xl px-8 py-9 text-center">
        <img
          src="/images/logo-kala-mark.png"
          alt=""
          width={80}
          height={80}
          className="animate-kala-logo h-16 w-auto object-contain"
        />

        <div className="animate-kala-text mt-4">
          <p className="text-2xl font-bold tracking-tight text-[#111827]">
            kala.id
          </p>
          <p className="mt-1 text-xs font-medium tracking-wide text-[#374151]">
            Alat Bersih, Momen Tenang
          </p>
        </div>

        <div className="mt-5 h-0.5 w-28 overflow-hidden rounded-full bg-stone-900/12">
          <div className="animate-kala-line h-full w-full bg-[#C83700]" />
        </div>
      </div>
    </div>
  );
}
