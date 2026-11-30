"use client";

import React from "react";
import { Play, Sparkles, Volume2 } from "lucide-react";
import type { VoiceStage } from "@/lib/types";
import { speakText } from "@/lib/api";

interface SoundboxWidgetProps {
  lastMessage: string;
  stage: VoiceStage;
  onMorningBriefing: () => void;
  briefingLoading?: boolean;
}

export function SoundboxWidget({
  lastMessage,
  stage,
  onMorningBriefing,
  briefingLoading = false,
}: SoundboxWidgetProps) {
  const isSpeaking = stage === "speaking";
  const isProcessing = stage === "processing";

  const ledClass = isSpeaking
    ? "bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.9)]"
    : isProcessing
    ? "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]"
    : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]";

  return (
    <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#171923] to-[#0f1118] p-4 shadow-lg">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full ${ledClass} ${isSpeaking || isProcessing ? "animate-pulse" : ""}`}
          />
          <span className="font-mono text-xs uppercase tracking-wider text-zinc-300">
            {isSpeaking ? "Speaking Hindi" : isProcessing ? "Thinking" : "Soundbox Ready"}
          </span>
        </div>
        <span className="font-mono text-xs font-bold tracking-wide text-cyan-300">
          MUNEEM BOX
        </span>
      </div>

      {/* Decorative speaker grille */}
      <div aria-hidden="true" className="my-3 flex items-center justify-center">
        <div className="grid grid-cols-6 gap-1.5 rounded-xl bg-black/45 px-4 py-2.5">
          {Array.from({ length: 18 }).map((_, i) => (
            <span key={i} className="h-1.5 w-1.5 rounded-full bg-zinc-700" />
          ))}
        </div>
      </div>

      {/* Spoken Output */}
      <div className="rounded-xl border border-white/10 bg-black/50 p-3">
        <div className="flex items-start gap-2.5" aria-live="polite" aria-atomic="true">
          <Volume2
            aria-hidden="true"
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              isSpeaking ? "animate-pulse text-cyan-300" : "text-zinc-400"
            }`}
          />
          <p className="text-xs leading-relaxed text-zinc-200">
            {lastMessage ||
              "Namaste! Boliye kya likhna hai — jaise 'Sharma ji ka 500 udhaar'."}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => speakText(lastMessage || "VoiceKhata Soundbox taiyaar hai.")}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
          >
            <Play className="h-3 w-3" aria-hidden="true" />
            Replay Hindi
          </button>

          <button
            type="button"
            onClick={onMorningBriefing}
            disabled={briefingLoading}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-500/15 px-2.5 py-1 text-xs font-medium text-orange-200 transition hover:bg-orange-500/25 disabled:opacity-50"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {briefingLoading ? "Loading..." : "Morning Briefing"}
          </button>
        </div>
      </div>
    </div>
  );
}
