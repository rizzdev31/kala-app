import type { Metadata } from "next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AlpineMistBackdrop } from "@/components/AlpineMistBackdrop";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const ibmMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "kala.id | Reservasi Alat Pendakian Sidoarjo & Sekitarnya",
  description:
    "Alat Bersih, Momen Tenang. Pemesanan online perlengkapan gunung dengan cek ketersediaan unit riil, gratis antar area Sidoarjo.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${jakarta.variable} ${ibmMono.variable}`}>
      <body>
        <AlpineMistBackdrop />
        <a href="#main-content" className="skip-link">
          Langsung ke konten utama
        </a>
        {children}
      </body>
    </html>
  );
}
