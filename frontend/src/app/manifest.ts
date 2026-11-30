import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VoiceKhata — बोल हिसाब | AI Business OS for Bharat",
    short_name: "VoiceKhata",
    description: "Zero-key voice bookkeeping, smart Udhaar, GST Autopilot, and 5-agent CFO for Indian SMBs.",
    start_url: "/",
    display: "standalone",
    background_color: "#090a10",
    theme_color: "#ea580c",
    icons: [
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
