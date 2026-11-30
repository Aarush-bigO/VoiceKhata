"use client";

import React, { useEffect, useRef } from "react";
import type { VoiceStage } from "@/lib/types";

interface AuraVisualizerProps {
  stage: VoiceStage;
  audioLevelRef: React.MutableRefObject<number>;
  language: string;
}

const STAGE_META: Record<
  VoiceStage,
  { label: string; tintBg: string; badgeClass: string; barGradient: string }
> = {
  idle: {
    label: "STANDBY • TAP OR HOLD TO SPEAK",
    tintBg: "#EFE7D6",
    badgeClass: "border-zinc-900 bg-[#FFFDF8] text-zinc-900",
    barGradient: "linear-gradient(180deg, #c83718, #ea580c)",
  },
  listening: {
    label: "LISTENING LIVE • HINGLISH / HINDI",
    tintBg: "#E6F6EC",
    badgeClass: "border-emerald-900 bg-emerald-100 text-emerald-950",
    barGradient: "linear-gradient(180deg, #15803d, #22c55e)",
  },
  processing: {
    label: "NLU PARSING • EXTRACTING ENTITIES",
    tintBg: "#FEF3C7",
    badgeClass: "border-amber-900 bg-amber-100 text-amber-950",
    barGradient: "linear-gradient(180deg, #b45309, #f59e0b)",
  },
  speaking: {
    label: "SOUNDBOX REPLY • HINDI TTS",
    tintBg: "#E0F2FE",
    badgeClass: "border-sky-900 bg-sky-100 text-sky-950",
    barGradient: "linear-gradient(180deg, #0369a1, #0ea5e9)",
  },
};

export const AuraVisualizer = React.memo(function AuraVisualizer({
  stage,
  audioLevelRef,
  language,
}: AuraVisualizerProps) {
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);
  const meta = STAGE_META[stage];

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (stage === "idle" || prefersReduced) {
      barRefs.current.forEach((el, idx) => {
        if (!el) return;
        const centerBias = 1 - Math.abs(idx - 13.5) / 15;
        el.style.transform = `scaleY(${(0.24 + centerBias * 0.22).toFixed(3)})`;
      });
      return;
    }

    let rafId = 0;
    let phase = 0;

    const animate = () => {
      phase += 0.14;
      const amp = stage === "listening" ? Math.max(0.28, audioLevelRef.current) : 0.65;
      barRefs.current.forEach((el, idx) => {
        if (!el) return;
        const centerBias = 1 - Math.abs(idx - 13.5) / 15;
        const wave = Math.abs(Math.sin(phase + idx * 0.42));
        const scale = Math.min(1, 0.2 + centerBias * wave * amp * 0.95);
        el.style.transform = `scaleY(${scale.toFixed(3)})`;
      });
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, [audioLevelRef, stage]);

  return (
    <div className="flex flex-col items-center gap-3 py-4">
      <div
        aria-live="polite"
        aria-atomic="true"
        className={`inline-flex items-center gap-2 rounded-full border-[1.5px] px-3 py-1 font-mono text-xs font-bold tracking-wider uppercase transition-colors ${meta.badgeClass}`}
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${
            stage === "listening"
              ? "animate-ping bg-emerald-600"
              : stage === "processing"
              ? "animate-pulse bg-amber-600"
              : stage === "speaking"
              ? "animate-pulse bg-sky-600"
              : "bg-[#c83718]"
          }`}
        />
        <span>{meta.label}</span>
        <span aria-hidden="true" className="text-zinc-500">|</span>
        <span>{language}</span>
      </div>

      <div
        aria-hidden="true"
        className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border-[1.5px] border-zinc-900 px-4"
        style={{ backgroundColor: meta.tintBg }}
      >
        <div className="relative z-10 flex h-16 items-center justify-center gap-1">
          {Array.from({ length: 28 }, (_, idx) => (
            <div
              key={idx}
              ref={(node) => {
                barRefs.current[idx] = node;
              }}
              className="h-14 w-1.5 origin-center rounded-full will-change-transform"
              style={{
                background: meta.barGradient,
                transform: "scaleY(0.32)",
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
