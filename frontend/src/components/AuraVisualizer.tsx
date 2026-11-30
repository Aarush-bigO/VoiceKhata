"use client";

import React, { useEffect, useRef } from "react";
import type { VoiceStage } from "@/lib/types";

interface AuraVisualizerProps {
  stage: VoiceStage;
  audioLevelRef: React.MutableRefObject<number>;
  language: string;
}

const STAGE_LABEL: Record<VoiceStage, string> = {
  idle: "STANDBY",
  listening: "LISTENING",
  processing: "PARSING",
  speaking: "SPEAKING",
};

export const AuraVisualizer = React.memo(function AuraVisualizer({
  stage,
  audioLevelRef,
  language,
}: AuraVisualizerProps) {
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);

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
    <div className="flex h-[220px] flex-col items-center justify-center gap-5 rounded-2xl border border-white/10 bg-[#0b0b0e] px-6">
      <div
        aria-live="polite"
        aria-atomic="true"
        className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#d6c3a5]"
      >
        {STAGE_LABEL[stage]} · {language}
      </div>

      <div aria-hidden="true" className="flex h-16 items-center justify-center gap-1.5">
        {Array.from({ length: 28 }, (_, idx) => (
          <div
            key={idx}
            ref={(node) => {
              barRefs.current[idx] = node;
            }}
            className="h-14 w-[2px] origin-center rounded-full bg-gradient-to-t from-zinc-700 via-white to-[#d6c3a5] will-change-transform"
            style={{ transform: "scaleY(0.32)" }}
          />
        ))}
      </div>
    </div>
  );
});
