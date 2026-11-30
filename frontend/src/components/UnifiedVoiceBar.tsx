"use client";

import React, { useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Camera, ChevronDown, Loader2, Mic, MicOff, Volume2 } from "lucide-react";
import { AuraVisualizer } from "./AuraVisualizer";
import type { AvatarReactionCue } from "./Avatar3DStage";
import type { ParsedVoiceEntities, VoiceStage } from "@/lib/types";
import { formatINR } from "@/lib/api";

const Avatar3DStage = dynamic(
  () => import("./Avatar3DStage").then((m) => m.Avatar3DStage),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[400px] w-full items-center justify-center rounded-2xl border border-white/10 bg-[#0b0b0e] text-[11px] font-light uppercase tracking-[0.28em] text-zinc-400 sm:h-[460px]">
        Atelier Studio
      </div>
    ),
  }
);

const QUICK_PROMPTS = [
  "Sharma ji ko 800 atta udhaar diya",
  "Priya Textiles se 3500 UPI mila",
  "Paanch hazaar rent diya",
  "Aaj kaisa raha?",
];

interface UnifiedVoiceBarProps {
  stage: VoiceStage;
  audioLevelRef: React.MutableRefObject<number>;
  language: string;
  transcript: string;
  parsed: ParsedVoiceEntities | null;
  speechSupported: boolean;
  avatarReaction?: AvatarReactionCue | null;
  voiceInputRef: React.RefObject<HTMLInputElement>;
  onToggleMic: () => void;
  onStartHoldMic?: () => void;
  onStopHoldMic?: () => void;
  onSubmitText: (text: string) => void;
  onScanSample: (mode: "khata" | "bill", file?: File) => void;
}

export function UnifiedVoiceBar({
  stage,
  audioLevelRef,
  language,
  transcript,
  parsed,
  speechSupported,
  avatarReaction = null,
  voiceInputRef,
  onToggleMic,
  onStartHoldMic,
  onStopHoldMic,
  onSubmitText,
  onScanSample,
}: UnifiedVoiceBarProps) {
  const inputId = useId();
  const samplesPopoverId = useId();
  const [textInput, setTextInput] = useState("");
  const [visualMode, setVisualMode] = useState<"3d" | "orb">("3d");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const didHoldRef = useRef(false);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned) return;
    onSubmitText(cleaned);
    setTextInput("");
  };

  const handlePointerDown = () => {
    didHoldRef.current = false;
    if (!onStartHoldMic || stage === "listening") return;
    holdTimerRef.current = window.setTimeout(() => {
      didHoldRef.current = true;
      onStartHoldMic();
    }, 280);
  };

  const handlePointerUp = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (didHoldRef.current && onStopHoldMic) {
      onStopHoldMic();
    }
  };

  const isListening = stage === "listening";
  const isProcessing = stage === "processing";

  return (
    <section aria-label="Voice Atelier" className="space-y-3">
      {/* Sculptural 3D Showcase or Waveform */}
      {visualMode === "3d" ? (
        <Avatar3DStage
          stage={stage}
          reaction={avatarReaction}
          onSwitchToWaveform={() => setVisualMode("orb")}
        />
      ) : (
        <div className="relative">
          <AuraVisualizer stage={stage} audioLevelRef={audioLevelRef} language={language} />
          <button
            type="button"
            onClick={() => setVisualMode("3d")}
            className="ghost-pill absolute right-3 top-3 px-3 py-1 text-[10px] uppercase tracking-[0.2em]"
          >
            3D Avatar
          </button>
        </div>
      )}

      {/* Minimalist Ghost-Pill Command Bar */}
      <form
        onSubmit={handleFormSubmit}
        className="flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.03] p-1.5 backdrop-blur-md transition focus-within:border-[#d6c3a5]"
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={() => {
            if (didHoldRef.current) {
              didHoldRef.current = false;
              return;
            }
            onToggleMic();
          }}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          disabled={isProcessing}
          aria-pressed={isListening}
          aria-keyshortcuts="Control+Space"
          aria-label={isListening ? "Stop voice capture" : "Start voice capture (Control+Space)"}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition ${
            isListening
              ? "border-white bg-white text-black"
              : isProcessing
              ? "border-[#d6c3a5] bg-[#d6c3a5] text-black"
              : stage === "speaking"
              ? "border-[#d6c3a5] text-[#d6c3a5]"
              : "border-white/25 text-white hover:border-white"
          }`}
        >
          {isProcessing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : stage === "speaking" ? (
            <Volume2 className="h-4 w-4 animate-pulse" aria-hidden="true" />
          ) : isListening ? (
            <MicOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
        </motion.button>

        <label htmlFor={inputId} className="sr-only">
          Speak or enter command
        </label>
        <input
          id={inputId}
          ref={voiceInputRef}
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder="Speak or command..."
          aria-keyshortcuts="/"
          disabled={isProcessing}
          className="min-w-0 flex-1 bg-transparent px-1 text-xs font-light tracking-wide text-white placeholder-zinc-500 focus:outline-none sm:text-sm"
        />

        {/* Quick Prompts & Scan tucked cleanly inside dropdown */}
        <button
          type="button"
          {...({ popovertarget: samplesPopoverId } as Record<string, string>)}
          className="hidden items-center gap-1 rounded-full px-2.5 py-1 text-[10px] uppercase tracking-[0.2em] text-zinc-400 hover:text-white sm:inline-flex"
        >
          <span>Prompts</span>
          <ChevronDown className="h-3 w-3" aria-hidden="true" />
        </button>
        <div
          id={samplesPopoverId}
          {...({ popover: "auto" } as Record<string, string>)}
          className="atelier-dropdown-end w-72 rounded-2xl border border-white/15 bg-[#0e0e12]/95 p-2 text-left text-xs text-zinc-200 shadow-2xl backdrop-blur-xl"
        >
          <div className="px-2.5 py-1.5 text-[10px] uppercase tracking-[0.2em] text-zinc-500">
            Voice Examples
          </div>
          {QUICK_PROMPTS.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => onSubmitText(ex)}
              className="block w-full rounded-xl px-2.5 py-2 text-left text-xs font-light text-zinc-200 hover:bg-white/10 hover:text-white"
            >
              {ex}
            </button>
          ))}
          <div className="my-1 border-t border-white/10" />
          <button
            type="button"
            onClick={() => onScanSample("khata")}
            className="block w-full rounded-xl px-2.5 py-2 text-left text-[11px] uppercase tracking-[0.16em] text-[#d6c3a5] hover:bg-white/10"
          >
            Scan Paper Khata
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          aria-label="Upload bill or khata image"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onScanSample("bill", file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Scan bill image"
          className="rounded-full p-2 text-zinc-400 transition hover:text-white"
        >
          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="submit"
          disabled={!textInput.trim() || isProcessing}
          aria-label="Submit command"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition hover:border-white disabled:opacity-30"
        >
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </form>

      {/* Single quiet confirmation / mic hint line only when relevant */}
      <AnimatePresence>
        {(transcript || parsed || !speechSupported) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-wrap items-center justify-between gap-2 px-2 font-mono text-[11px] text-zinc-400"
          >
            <span className="truncate">
              {transcript ? `"${transcript}"` : !speechSupported ? "Keyboard mode active" : ""}
            </span>
            {parsed && parsed.total_amount !== undefined && parsed.total_amount > 0 && (
              <span className="text-[#d6c3a5] tabular-nums">
                {parsed.customer_name} · {parsed.type?.toUpperCase()} ·{" "}
                {formatINR(parsed.total_amount)}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
