import type { Metadata, Viewport } from "next";
import "./globals.css";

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
    <html lang="hi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,300;1,400;1,500&family=Inter:wght@300;400;500;600&family=Noto+Sans+Devanagari:wght@300;400;500&display=swap"
        />
      </head>
      <body className="antialiased min-h-screen font-sans">{children}</body>
    </html>
  );
}
