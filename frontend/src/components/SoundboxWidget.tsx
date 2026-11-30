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
    ? "bg-sky-600"
    : isProcessing
    ? "bg-amber-500"
    : "bg-emerald-600";

  return (
    <div className="khata-card rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full border border-zinc-900 ${ledClass} ${
              isSpeaking || isProcessing ? "animate-pulse" : ""
            }`}
          />
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-800">
            {isSpeaking ? "Speaking Hindi" : isProcessing ? "Thinking" : "Soundbox Ready"}
          </span>
        </div>
        <span className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-amber-300">
          MUNEEM BOX
        </span>
      </div>

      {/* Physical countertop soundbox speaker grille */}
      <div aria-hidden="true" className="my-3 flex items-center justify-center">
        <div className="grid grid-cols-8 gap-1.5 rounded-xl border-[1.5px] border-zinc-900 bg-[#EFE8DA] px-4 py-2">
          {Array.from({ length: 24 }).map((_, i) => (
            <span key={i} className="h-1.5 w-1.5 rounded-full bg-zinc-800/75" />
          ))}
        </div>
      </div>

      {/* Spoken readout screen */}
      <div className="rounded-xl border-[1.5px] border-zinc-900 bg-[#FFFDF8] p-3">
        <div className="flex items-start gap-2.5" aria-live="polite" aria-atomic="true">
          <Volume2
            aria-hidden="true"
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              isSpeaking ? "animate-pulse text-sky-700" : "text-zinc-600"
            }`}
          />
          <p className="text-xs font-medium leading-relaxed text-zinc-900">
            {lastMessage ||
              "Namaste! Boliye kya likhna hai — jaise 'Sharma ji ka 500 udhaar'."}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => speakText(lastMessage || "VoiceKhata Soundbox taiyaar hai.")}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border-[1.5px] border-zinc-900 bg-[#E0F2FE] px-2.5 py-1 text-xs font-bold text-sky-950 transition hover:bg-sky-200"
          >
            <Play className="h-3 w-3" aria-hidden="true" />
            Replay Hindi
          </button>

          <button
            type="button"
            onClick={onMorningBriefing}
            disabled={briefingLoading}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border-[1.5px] border-zinc-900 bg-[#fde6dc] px-2.5 py-1 text-xs font-bold text-[#9a2810] transition hover:bg-orange-200 disabled:opacity-50"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {briefingLoading ? "Loading..." : "Morning Briefing"}
          </button>
        </div>
      </div>
    </div>
  );
}
