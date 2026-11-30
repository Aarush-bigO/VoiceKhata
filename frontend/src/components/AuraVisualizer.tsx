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
  { label: string; glowColor: string; badgeClass: string; barGradient: string }
> = {
  idle: {
    label: "STANDBY • TAP OR HOLD TO SPEAK",
    glowColor: "rgba(249, 115, 22, 0.14)",
    badgeClass: "border-zinc-700 bg-zinc-900/90 text-zinc-300",
    barGradient: "linear-gradient(180deg, rgba(251,146,60,0.7), rgba(249,115,22,0.28))",
  },
  listening: {
    label: "LISTENING LIVE • HINGLISH / HINDI",
    glowColor: "rgba(34, 197, 94, 0.25)",
    badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
    barGradient: "linear-gradient(180deg, #4ade80, #16a34a)",
  },
  processing: {
    label: "NLU PARSING • EXTRACTING ENTITIES",
    glowColor: "rgba(251, 191, 36, 0.22)",
    badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-200",
    barGradient: "linear-gradient(180deg, #fbbf24, #d97706)",
  },
  speaking: {
    label: "SOUNDBOX REPLY • HINDI TTS",
    glowColor: "rgba(34, 211, 238, 0.22)",
    badgeClass: "border-cyan-500/40 bg-cyan-500/15 text-cyan-200",
    barGradient: "linear-gradient(180deg, #22d3ee, #0284c7)",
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
    <div className="flex flex-col items-center gap-3">
      {/* Live stage badge */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs tracking-wider uppercase transition-colors ${meta.badgeClass}`}
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${
            stage === "listening"
              ? "animate-ping bg-emerald-400"
              : stage === "processing"
              ? "animate-pulse bg-amber-400"
              : stage === "speaking"
              ? "animate-pulse bg-cyan-400"
              : "bg-orange-400"
          }`}
        />
        <span>{meta.label}</span>
        <span aria-hidden="true" className="text-zinc-400">|</span>
        <span className="text-zinc-200">{language}</span>
      </div>

      {/* Aura Halo + GPU Compositor Transform Waveform */}
      <div
        aria-hidden="true"
        className="relative flex h-20 w-full max-w-md items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-black/45 px-4"
        style={{ boxShadow: `inset 0 0 ${stage === "idle" ? 28 : 52}px ${meta.glowColor}` }}
      >
        <div className="relative z-10 flex h-14 items-center justify-center gap-1">
          {Array.from({ length: 28 }, (_, idx) => (
            <div
              key={idx}
              ref={(node) => {
                barRefs.current[idx] = node;
              }}
              className="h-12 w-1.5 origin-center rounded-full will-change-transform"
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
