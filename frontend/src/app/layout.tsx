import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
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
    <html lang="hi" className={`${inter.variable} ${cormorant.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@300;400;500&display=swap"
        />
      </head>
      <body className="antialiased min-h-screen font-sans">{children}</body>
    </html>
  );
}
