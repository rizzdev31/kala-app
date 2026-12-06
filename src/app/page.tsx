import React from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { BookingFlow } from "@/components/BookingFlow";
import { OpeningSplash } from "@/components/OpeningSplash";

export default function HomePage() {
  return (
    <div className="min-h-dvh">
      <OpeningSplash />
      <SiteHeader currentPath="booking" />
      <main id="main-content">
        <BookingFlow />
      </main>
    </div>
  );
}
