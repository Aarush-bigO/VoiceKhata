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
      <div className="flex h-full w-full items-center justify-center bg-[#050507] text-[11px] font-light uppercase tracking-[0.34em] text-zinc-400">
        Atelier Studio
      </div>
    ),
  }
);

const QUICK_PROMPTS = [
  "Sharma ji ko sawa hazaar atta udhaar diya",
  "Aaj kaisa raha?",
  "Sold 4200 Basmati Rice to Patel Kirana via Google Pay",
  "Who owes me money?",
  "How much GST do I owe?",
  "30 day cashflow forecast?",
  "Any fraud or anomaly alerts?",
  "Best collection strategy for overdue udhaar?",
  "Wheat rate in mandi?",
  "Verify IFSC SBIN0000691",
  "What schemes can I apply for?",
];

interface UnifiedVoiceBarProps {
  stage: VoiceStage;
  audioLevelRef: React.MutableRefObject<number>;
  language: string;
  transcript: string;
  parsed: ParsedVoiceEntities | null;
  lastVoiceReply?: string;
  speechSupported: boolean;
  avatarReaction?: AvatarReactionCue | null;
  personaId?: string;
  onPersonaChange?: (id: string) => void;
  onHearCharacter?: (id: string) => void;
  onHearReply?: () => void;
  voiceInputRef: React.RefObject<HTMLInputElement>;
  onToggleMic: () => void;
  onStartHoldMic?: () => void;
  onStopHoldMic?: () => void;
  onSubmitText: (text: string) => void;
  onScanSample: (mode: "khata" | "bill", file?: File) => void;
  footerSlot?: React.ReactNode;
}

export function UnifiedVoiceBar({
  stage,
  audioLevelRef,
  language,
  transcript,
  parsed,
  lastVoiceReply = "",
  speechSupported,
  avatarReaction = null,
  personaId,
  onPersonaChange,
  onHearCharacter,
  onHearReply,
  voiceInputRef,
  onToggleMic,
  onStartHoldMic,
  onStopHoldMic,
  onSubmitText,
  onScanSample,
  footerSlot,
}: UnifiedVoiceBarProps) {
  const inputId = useId();
  const samplesPopoverId = useId();
  const samplesPopoverRef = useRef<HTMLDivElement | null>(null);
  const [textInput, setTextInput] = useState("");
  const [visualMode, setVisualMode] = useState<"3d" | "orb">("3d");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const didHoldRef = useRef(false);

  const closeSamplesPopover = () => {
    try {
      (samplesPopoverRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null)?.hidePopover?.();
    } catch {
      // Ignore if already dismissed
    }
  };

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
    <section aria-label="Voice Atelier" className="relative h-full w-full overflow-hidden">
      {/* Full-Viewport 3D Showcase or Ambient Waveform */}
      {visualMode === "3d" ? (
        <Avatar3DStage
          stage={stage}
          reaction={avatarReaction}
          personaId={personaId}
          onPersonaChange={onPersonaChange}
          onHearCharacter={onHearCharacter}
          onSwitchToWaveform={() => setVisualMode("orb")}
        />
      ) : (
        <div className="relative h-full w-full">
          <AuraVisualizer stage={stage} audioLevelRef={audioLevelRef} language={language} />
          <button
            type="button"
            onClick={() => setVisualMode("3d")}
            className="ghost-pill absolute right-6 top-[78px] z-20 bg-black/50 px-3.5 py-1.5 text-[10px] uppercase tracking-[0.22em] backdrop-blur-xl sm:right-8 sm:top-[82px]"
          >
            3D Avatar
          </button>
        </div>
      )}

      {/* Floating Center-Bottom Editorial Whisper + Frosted Glass Voice Bar + Quiet Metrics */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center gap-3 px-4 sm:bottom-6">
        <AnimatePresence mode="wait">
          {transcript || parsed || lastVoiceReply ? (
            <motion.div
              key={transcript || lastVoiceReply}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="pointer-events-auto flex max-w-[660px] flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl border border-white/15 bg-black/75 px-5 py-2 text-center text-[11px] font-light leading-relaxed text-zinc-200 shadow-2xl backdrop-blur-2xl"
            >
              {transcript && <span className="text-zinc-400">&ldquo;{transcript}&rdquo;</span>}
              {parsed && parsed.total_amount !== undefined && parsed.total_amount > 0 ? (
                <span className="font-mono text-[#d6c3a5] tabular-nums">
                  {parsed.customer_name} · {parsed.type?.toUpperCase()} · {formatINR(parsed.total_amount)}
                </span>
              ) : lastVoiceReply ? (
                <span className="text-[#f5f2eb]">{lastVoiceReply}</span>
              ) : null}
            </motion.div>
          ) : (
            <motion.div
              key="whisper-title"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-center"
            >
              <p className="font-editorial text-xl font-light italic tracking-wide text-[#f5f2eb]/80 drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] sm:text-2xl">
                Speak your ledger.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Minimalist Floating Frosted Pill Command Bar */}
        <form
          onSubmit={handleFormSubmit}
          className="pointer-events-auto flex w-full max-w-[580px] items-center gap-2 rounded-full border border-white/20 bg-[#0b0b0f]/75 p-1.5 shadow-[0_20px_70px_rgba(0,0,0,0.85)] backdrop-blur-2xl transition focus-within:border-[#d6c3a5]"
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
                : "border-white/25 text-white hover:border-[#d6c3a5]"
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
            placeholder={speechSupported ? "Speak or command..." : "Enter command..."}
            aria-keyshortcuts="/"
            disabled={isProcessing}
            className="min-w-0 flex-1 bg-transparent px-1.5 text-xs font-light tracking-wide text-white placeholder-zinc-500 focus:outline-none sm:text-sm"
          />

          {/* Quick Prompts & Scan tucked cleanly inside upward dropdown */}
          <button
            type="button"
            {...({ popovertarget: samplesPopoverId } as Record<string, string>)}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] uppercase tracking-[0.18em] text-zinc-400 transition hover:text-white sm:px-2.5 sm:text-[10px] sm:tracking-[0.22em]"
          >
            <span>Prompts</span>
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          </button>
          <div
            ref={samplesPopoverRef}
            id={samplesPopoverId}
            {...({ popover: "auto" } as Record<string, string>)}
            className="atelier-dropdown-up-end w-72 rounded-2xl border border-white/15 bg-[#0c0c10]/95 p-2 text-left text-xs text-zinc-200 shadow-2xl backdrop-blur-2xl"
          >
            <div className="px-2.5 py-1.5 text-[10px] uppercase tracking-[0.22em] text-zinc-500">
              Voice Prompts
            </div>
            {QUICK_PROMPTS.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  closeSamplesPopover();
                  onSubmitText(ex);
                }}
                className="block w-full rounded-xl px-2.5 py-2 text-left text-xs font-light text-zinc-200 hover:bg-white/10 hover:text-white"
              >
                {ex}
              </button>
            ))}
            <div className="my-1 border-t border-white/10" />
            <button
              type="button"
              onClick={() => {
                closeSamplesPopover();
                onScanSample("khata");
              }}
              className="block w-full rounded-xl px-2.5 py-2 text-left text-[11px] uppercase tracking-[0.18em] text-[#d6c3a5] hover:bg-white/10"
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
          {onHearReply && (
            <button
              type="button"
              onClick={onHearReply}
              aria-label="Hear character voice or reply"
              title="Hear character voice"
              className="rounded-full p-2 text-zinc-400 transition hover:text-[#d6c3a5]"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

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
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition hover:border-[#d6c3a5] disabled:opacity-30"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>

        {footerSlot && <div className="pointer-events-auto">{footerSlot}</div>}
      </div>
    </section>
  );
}
