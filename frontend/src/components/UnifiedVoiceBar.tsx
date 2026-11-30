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
      <div className="flex h-[320px] w-full items-center justify-center rounded-xl border-[1.5px] border-zinc-900 bg-[#EFE8DA] font-mono text-xs font-bold text-zinc-700">
        Loading 3D Muneem Avatar Studio...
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
        className="w-full bg-transparent text-xs font-medium text-zinc-950 placeholder-zinc-500 focus:outline-none sm:text-sm"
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
    <section
      aria-label="Muneem Voice & 3D Avatar Desk"
      className="khata-card rounded-2xl p-4 sm:p-5"
    >
      {/* Studio Deck Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-900/15 pb-3">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-zinc-950 sm:text-xl">
            <span className="text-[#c83718]">Muneem Desk</span> · बोल हिसाब
          </h1>
          <p className="text-xs text-zinc-600">
            Speak Hindi, English or Hinglish to log khata, udhaar &amp; GST
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border-[1.5px] border-zinc-900 bg-[#EFE8DA] p-0.5 text-[11px] font-bold">
          <button
            type="button"
            aria-pressed={visualMode === "3d"}
            onClick={() => setVisualMode("3d")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
              visualMode === "3d"
                ? "bg-zinc-900 text-white"
                : "text-zinc-800 hover:bg-white/60"
            }`}
          >
            <UserRound className="h-3 w-3" aria-hidden="true" />
            3D Avatar
          </button>
          <button
            type="button"
            aria-pressed={visualMode === "orb"}
            onClick={() => setVisualMode("orb")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
              visualMode === "orb"
                ? "bg-zinc-900 text-white"
                : "text-zinc-800 hover:bg-white/60"
            }`}
          >
            <Orbit className="h-3 w-3" aria-hidden="true" />
            Waveform
          </button>
        </div>
      </div>

      {/* Stage Area */}
      {visualMode === "3d" ? (
        <Avatar3DStage stage={stage} reaction={avatarReaction} />
      ) : (
        <AuraVisualizer stage={stage} audioLevelRef={audioLevelRef} language={language} />
      )}

      {/* Mic + Command Input Pill */}
      <div className="mt-4 flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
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
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-zinc-900 shadow-[3px_3px_0_#18181B] transition ${
              isListening
                ? "bg-emerald-600 text-white"
                : isProcessing
                ? "bg-amber-400 text-zinc-950"
                : stage === "speaking"
                ? "bg-sky-600 text-white"
                : "bg-[#c83718] text-white hover:bg-[#b02f14]"
            }`}
          >
            {isProcessing ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : stage === "speaking" ? (
              <Volume2 className="h-5 w-5 animate-pulse" aria-hidden="true" />
            ) : isListening ? (
              <MicOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Mic className="h-5 w-5" aria-hidden="true" />
            )}
          </motion.button>

          <form
            onSubmit={handleFormSubmit}
            className="flex flex-1 items-center gap-1.5 rounded-xl border-[1.5px] border-zinc-900 bg-[#FFFDF8] p-1 pl-3 shadow-[2px_2px_0_#18181B]"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#c83718]" aria-hidden="true" />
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
              aria-label="Upload paper khata or bill image"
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
              title="Snap-a-Khata / Bill Photo"
              aria-label="Upload bill or khata photo"
              className="rounded-lg border border-zinc-900/20 bg-white p-1.5 text-zinc-800 hover:border-zinc-900"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="submit"
              disabled={!textInput.trim() || isProcessing}
              aria-label="Send command"
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Record</span>
            </button>
          </form>
        </div>

        {!speechSupported && (
          <p className="text-[11px] font-medium text-amber-800">
            Mic SpeechRecognition unavailable here — type Hinglish commands or click a phrase below.
          </p>
        )}

        {/* Quick Voice / Scan Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            "Sharma ji ko 800 atta udhaar diya",
            "Priya Textiles se 3500 UPI mila",
            "Paanch hazaar rent diya",
            "Aaj kaisa raha?",
          ].map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => onSubmitText(ex)}
              className="rounded-md border border-zinc-900/25 bg-[#FFFDF8] px-2.5 py-1 text-[11px] font-medium text-zinc-900 hover:border-zinc-900 hover:bg-[#fde6dc]"
            >
              &ldquo;{ex}&rdquo;
            </button>
          ))}
          <button
            type="button"
            onClick={() => onScanSample("khata")}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-900 bg-[#EFE8DA] px-2.5 py-1 text-[11px] font-bold text-zinc-900 hover:bg-[#e5dbc6]"
          >
            <FileSpreadsheet className="h-3 w-3 text-[#c83718]" aria-hidden="true" />
            Demo Paper Khata
          </button>
        </div>

        {/* Thermal Receipt-Style Parsed Preview */}
        <AnimatePresence>
          {(transcript || parsed) && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-dashed border-zinc-900 bg-[#FFFBF2] px-3 py-2.5 text-xs"
            >
              {transcript && (
                <p className="text-zinc-700">
                  <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                    Heard:
                  </span>{" "}
                  <span className="font-semibold text-zinc-950">&ldquo;{transcript}&rdquo;</span>
                </p>
              )}
              {parsed && parsed.total_amount !== undefined && parsed.total_amount > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className="rounded bg-[#c83718] px-1.5 py-0.5 font-bold uppercase text-white">
                    {parsed.type}
                  </span>
                  <span className="font-bold text-zinc-950">{parsed.customer_name}</span>
                  <span className="font-bold text-emerald-800">
                    {formatINR(parsed.total_amount)}
                  </span>
                  {parsed.due_amount ? (
                    <span className="font-semibold text-amber-800">
                      Due {formatINR(parsed.due_amount)}
                    </span>
                  ) : null}
                  <span className="text-zinc-600">
                    HSN {parsed.hsn_code} · {parsed.latency_ms}ms
                  </span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
