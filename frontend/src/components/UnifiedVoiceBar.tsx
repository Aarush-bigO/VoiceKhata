"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  FileSpreadsheet,
  Loader2,
  Mic,
  MicOff,
  Orbit,
  Send,
  Sparkles,
  UserRound,
  Volume2,
} from "lucide-react";
import { AuraVisualizer } from "./AuraVisualizer";
import type { AvatarReactionCue } from "./Avatar3DStage";
import type { ParsedVoiceEntities, VoiceStage } from "@/lib/types";
import { formatINR } from "@/lib/api";

const Avatar3DStage = dynamic(
  () => import("./Avatar3DStage").then((m) => m.Avatar3DStage),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto flex h-[340px] w-full max-w-4xl items-center justify-center rounded-2xl border border-white/10 bg-[#0d101d] text-xs text-zinc-400">
        Initializing 3D Avatar Engine...
      </div>
    ),
  }
);

const HINGLISH_EXAMPLES = [
  "Sharma ji ko 800 rupay ka atta udhaar diya",
  "शर्मा जी को 800 रुपये का आटा उधार दिया",
  "Priya Textiles se 3500 UPI mila",
  "Paanch hazaar rent diya",
  "Sharma ji ne 5000 wapas diya",
  "Sharma ji ko 500 atta udhaar aur Ramesh se 1200 UPI mila",
  "Aaj kaisa raha hisaab batao?",
];

interface VoiceInputFieldProps {
  value: string;
  onChange: (val: string) => void;
  disabled: boolean;
  stage: VoiceStage;
  inputRef: React.RefObject<HTMLInputElement>;
}

// Isolated child prevents parent AuraVisualizer re-renders every 3.2s
function RotatingHintInput({ value, onChange, disabled, stage, inputRef }: VoiceInputFieldProps) {
  const [hintIdx, setHintIdx] = useState(0);
  const inputId = useId();

  useEffect(() => {
    if (value.trim() || stage !== "idle") return;
    const t = window.setInterval(() => {
      setHintIdx((prev) => (prev + 1) % HINGLISH_EXAMPLES.length);
    }, 3200);
    return () => window.clearInterval(t);
  }, [value, stage]);

  return (
    <>
      <label htmlFor={inputId} className="sr-only">
        Type Hindi, Hinglish, or English transaction command
      </label>
      <input
        id={inputId}
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`Speak or type: "${HINGLISH_EXAMPLES[hintIdx]}"`}
        aria-keyshortcuts="/"
        disabled={disabled}
        className="w-full bg-transparent text-sm text-white placeholder-zinc-400 focus:outline-none"
      />
    </>
  );
}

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
    <section className="relative rounded-3xl border border-white/10 bg-gradient-to-b from-[#151726]/95 to-[#0d0e17]/95 p-5 shadow-2xl md:p-7">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 left-1/2 h-56 w-[28rem] -translate-x-1/2 rounded-full bg-orange-500/10 blur-3xl"
      />

      <div className="relative z-10 flex flex-col items-center text-center">
        <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-4xl">
          <span className="gradient-text">VoiceKhata</span>{" "}
          <span className="font-semibold text-zinc-300">· बोल हिसाब</span>
        </h1>
        <p className="mt-1.5 max-w-xl text-sm text-zinc-300">
          India&apos;s Zero-Key Voice CFO — speak naturally in Hindi, English, or Hinglish to log
          sales, <span className="text-orange-300 font-medium">udhaar</span>, GST &amp; AI collections in real time.
        </p>

        {/* Switcher between full 3D TalkingHead Avatar and minimal 2D Aura Orb */}
        <div className="mt-4 inline-flex items-center gap-1 rounded-xl border border-white/15 bg-black/50 p-1 text-xs">
          <button
            type="button"
            aria-pressed={visualMode === "3d"}
            onClick={() => setVisualMode("3d")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition ${
              visualMode === "3d"
                ? "bg-orange-600 text-white"
                : "text-zinc-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
            3D Avatar Studio
          </button>
          <button
            type="button"
            aria-pressed={visualMode === "orb"}
            onClick={() => setVisualMode("orb")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition ${
              visualMode === "orb"
                ? "bg-orange-600 text-white"
                : "text-zinc-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
            Classic Orb
          </button>
        </div>

        <div className="mt-4 w-full">
          {visualMode === "3d" ? (
            <Avatar3DStage stage={stage} reaction={avatarReaction} />
          ) : (
            <AuraVisualizer stage={stage} audioLevelRef={audioLevelRef} language={language} />
          )}
        </div>

        {/* Hero Mic Button + Unified Input Pill + Snap-a-Khata */}
        <div className="mt-5 flex w-full max-w-2xl flex-col items-center gap-4">
          <div className="relative flex items-center justify-center">
            {isListening && (
              <>
                <span aria-hidden="true" className="absolute h-24 w-24 animate-ping rounded-full bg-emerald-500/25" />
                <span aria-hidden="true" className="absolute h-28 w-28 animate-pulse rounded-full bg-emerald-500/15" />
              </>
            )}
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
              className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full border transition-all duration-300 ${
                isListening
                  ? "border-emerald-300 bg-emerald-700 text-white shadow-[0_0_50px_rgba(34,197,94,0.55)]"
                  : isProcessing
                  ? "border-amber-300 bg-amber-500 text-zinc-950 shadow-[0_0_40px_rgba(251,191,36,0.45)]"
                  : stage === "speaking"
                  ? "border-cyan-300 bg-cyan-500 text-zinc-950 shadow-[0_0_40px_rgba(34,211,238,0.45)]"
                  : "border-orange-300/60 bg-gradient-to-br from-orange-600 to-amber-700 text-white mic-glow hover:scale-105"
              }`}
            >
              {isProcessing ? (
                <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
              ) : stage === "speaking" ? (
                <Volume2 className="h-8 w-8 animate-pulse" aria-hidden="true" />
              ) : isListening ? (
                <MicOff className="h-8 w-8" aria-hidden="true" />
              ) : (
                <Mic className="h-8 w-8" aria-hidden="true" />
              )}
            </motion.button>
          </div>

          {!speechSupported && (
            <p className="text-xs text-amber-300">
              Browser SpeechRecognition unavailable here — type Hinglish commands below or click any quick phrase.
            </p>
          )}

          {/* Unified Voice/Text/Scan Pill */}
          <form
            onSubmit={handleFormSubmit}
            className="flex w-full items-center gap-2 rounded-2xl border border-white/15 bg-black/55 p-1.5 pl-4 focus-within:ring-2 focus-within:ring-orange-400"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
            <RotatingHintInput
              value={textInput}
              onChange={setTextInput}
              disabled={isProcessing}
              stage={stage}
              inputRef={voiceInputRef}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onScanSample("khata", file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Upload Bill or Paper Khata photo"
              aria-label="Upload Bill or Paper Khata photo"
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/15"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Scan</span>
            </button>
            <button
              type="submit"
              disabled={!textInput.trim() || isProcessing}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-orange-500 disabled:opacity-40"
            >
              <span>Run</span>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>

          {/* 1-Click Hinglish Sample Commands + Snap-a-Khata Demo Chips */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {HINGLISH_EXAMPLES.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => onSubmitText(cmd)}
                className="min-h-[30px] rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 text-xs text-zinc-200 transition hover:border-orange-400/60 hover:bg-orange-500/15 hover:text-orange-200"
              >
                &ldquo;{cmd}&rdquo;
              </button>
            ))}
            <button
              type="button"
              onClick={() => onScanSample("khata")}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-cyan-500/35 bg-cyan-500/15 px-3 py-1 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
            >
              <FileSpreadsheet className="h-3 w-3" aria-hidden="true" />
              Try Paper Khata Scan
            </button>
          </div>
        </div>

        {/* Live Transcript & Extracted Entities Strip */}
        <AnimatePresence>
          {(transcript || parsed) && (
            <motion.div
              aria-live="polite"
              aria-atomic="true"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-5 w-full max-w-2xl rounded-2xl border border-white/15 bg-black/55 p-3.5 text-left"
            >
              {transcript && (
                <div className="text-xs text-zinc-300">
                  <span className="font-mono uppercase text-zinc-400">Transcript: </span>
                  <span className="text-sm font-medium text-white">&ldquo;{transcript}&rdquo;</span>
                </div>
              )}
              {parsed && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs">
                  <span className="rounded-md border border-orange-500/40 bg-orange-500/15 px-2 py-0.5 uppercase text-orange-200">
                    Intent: {parsed.type || "entry"}
                  </span>
                  {parsed.customer_name && (
                    <span className="rounded-md border border-blue-500/35 bg-blue-500/15 px-2 py-0.5 text-blue-200">
                      Party: {parsed.customer_name}
                    </span>
                  )}
                  {typeof parsed.total_amount === "number" && parsed.total_amount > 0 && (
                    <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                      Amount: {formatINR(parsed.total_amount)}
                    </span>
                  )}
                  {parsed.hsn_code && (
                    <span className="rounded-md border border-purple-500/35 bg-purple-500/15 px-2 py-0.5 text-purple-200">
                      HSN {parsed.hsn_code} ({parsed.gst_rate ?? 5}%)
                    </span>
                  )}
                  {parsed.engine && (
                    <span className="ml-auto text-zinc-400">
                      {parsed.engine} • {parsed.latency_ms ?? 10}ms
                    </span>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
