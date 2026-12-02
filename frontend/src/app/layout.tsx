import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  display: "swap",
  variable: "--font-inter",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-serif",
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["300", "400", "500"],
  display: "swap",
  variable: "--font-devanagari",
});

export const metadata: Metadata = {
  title: "VOICEKHATA — Bespoke Voice Ledger & Autonomous CFO",
  description:
    "Minimalist multilingual voice bookkeeping, UPI udhaar recovery, GSTR-3B autopilot, and 3D avatar studio.",
  icons: {
    icon: "/icons/icon.svg",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
  appleWebApp: {
    statusBarStyle: "black-translucent",
    title: "VOICEKHATA",
  },
};

export const viewport: Viewport = {
  themeColor: "#050507",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi" className={`${inter.variable} ${cormorant.variable} ${devanagari.variable}`}>
      <body className="antialiased min-h-screen font-sans">{children}</body>
    </html>
  );
}
