import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "600", "700"],
  display: "swap",
  variable: "--font-devanagari",
});

export const metadata: Metadata = {
  title: "VoiceKhata — बोल हिसाब | Voice-Powered Business Brain",
  description:
    "Zero-key voice bookkeeping, Smart Udhaar, GST Autopilot, and AI Agent Control Plane for 63M+ Indian kirana & retail businesses.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VoiceKhata",
  },
};

export const viewport: Viewport = {
  themeColor: "#090a10",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi" className={`${inter.variable} ${devanagari.variable}`}>
      <body className="antialiased min-h-screen font-sans">{children}</body>
    </html>
  );
}
