"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Sparkles, UserRound } from "lucide-react";
import type { TalkingHeadInstance } from "@/lib/avatar/avatarConfig";
import {
  AVATAR_EMOJIS,
  AVATAR_GESTURES,
  AVATAR_MOODS,
  AVATAR_PERSONAS,
  AVATAR_POSES,
  CAMERA_VIEWS,
  romanizeForLipSync,
} from "@/lib/avatar/avatarConfig";
import type { VoiceStage } from "@/lib/types";

export interface AvatarReactionCue {
  id: number;
  gesture?: string;
  mood?: string;
  emoji?: string;
  speakText?: string;
}

interface Avatar3DStageProps {
  stage: VoiceStage;
  reaction: AvatarReactionCue | null;
}

type ControlDrawerTab = "gestures" | "emojis" | "moods" | "poses" | "characters";

export function Avatar3DStage({ stage, reaction }: Avatar3DStageProps) {
  const characterSelectId = useId();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<TalkingHeadInstance | null>(null);
  const loadedPersonaRef = useRef<string | null>(null);

  const [personaId, setPersonaId] = useState<string>("Riya");
  const [viewMode, setViewMode] = useState<string>("upper");
  const [mood, setMood] = useState<string>("happy");
  const [mirrorGesture, setMirrorGesture] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<ControlDrawerTab>("gestures");
  const [isPausedMotion, setIsPausedMotion] = useState<boolean>(false);
  const [loadPct, setLoadPct] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastCueLabel, setLastCueLabel] = useState<string>("🙏 Namaste ready");

  const activePersona =
    AVATAR_PERSONAS.find((p) => p.id === personaId) || AVATAR_PERSONAS[0];

  const loadSelectedAvatar = useCallback(
    async (head: TalkingHeadInstance, persona = activePersona) => {
      setLoading(true);
      setLoadPct(5);
      setLoadError(null);
      try {
        await head.showAvatar(persona.config, (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            setLoadPct(Math.max(5, Math.min(99, Math.round((ev.loaded / ev.total) * 100))));
          }
        });
        loadedPersonaRef.current = persona.id;
        setMood(persona.config.avatarMood || "happy");
        head.setView(viewMode);
        head.playGesture("namaste", 2.5);
        setLastCueLabel(`${persona.label} loaded 🙏`);
      } catch (err) {
        console.error("Failed to load 3D avatar:", err);
        setLoadError("Could not initialize WebGL 3D avatar in this browser.");
      } finally {
        setLoading(false);
        setLoadPct(100);
      }
    },
    [activePersona, viewMode]
  );

  // Initialize TalkingHead WebGL stage once on mount & clean up on unmount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let instance: TalkingHeadInstance | null = null;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    import("@/lib/avatar/gnani-avatar.mjs")
      .then(async (mod) => {
        if (disposed || !container) return;
        const TalkingHeadCtor = mod.TalkingHead as unknown as new (
          node: HTMLElement,
          options?: Record<string, unknown>
        ) => TalkingHeadInstance;
        const created = new TalkingHeadCtor(container, {
          ttsEndpoint: "",
          lipsyncLang: "en",
          lipsyncModules: ["en"],
          cameraView: "upper",
          avatarMood: "happy",
          modelFPS: 30,
          modelPixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          lightAmbientIntensity: 2.2,
          lightDirectIntensity: 24,
          avatarIdleEyeContact: 0.4,
          avatarSpeakingEyeContact: 0.75,
        });
        instance = created;
        headRef.current = created;
        await loadSelectedAvatar(created, AVATAR_PERSONAS[0]);
        if (!disposed && prefersReducedMotion) {
          created.stop();
          setIsPausedMotion(true);
        }
      })
      .catch((err) => {
        console.error("Avatar module load error:", err);
        if (!disposed) {
          setLoadError("WebGL 3D engine could not start.");
          setLoading(false);
        }
      });

    return () => {
      disposed = true;
      if (instance) {
        try {
          instance.pauseSpeaking();
          instance.stopGesture(0);
          instance.stop();
        } catch {
          // Ignore teardown race
        }
      }
      if (container) container.innerHTML = "";
      headRef.current = null;
      loadedPersonaRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap GLB character cleanly when persona changes
  useEffect(() => {
    const head = headRef.current;
    if (!head || loadedPersonaRef.current === activePersona.id) return;
    void loadSelectedAvatar(head, activePersona);
  }, [activePersona, loadSelectedAvatar]);

  // Camera view changes cleanly without reloading the model
  useEffect(() => {
    const head = headRef.current;
    if (!head || loading) return;
    try {
      head.setView(viewMode);
    } catch {
      // Ignore view transition while model swaps
    }
  }, [viewMode, loading]);

  // React to VoiceStage transitions
  useEffect(() => {
    const head = headRef.current;
    if (!head || loading) return;
    try {
      if (stage === "listening") {
        head.lookAtCamera(3500);
        head.setMood("neutral");
        setLastCueLabel("👂 Sun raha hoon...");
      } else if (stage === "processing") {
        void head.speakEmoji("🤔");
        setLastCueLabel("🤔 Analyzing khata...");
      }
    } catch {
      // Safe fallback
    }
  }, [stage, loading]);

  // React to VoiceKhata transaction / voice cues (gestures, mood, emojis, spoken lip-sync)
  useEffect(() => {
    const head = headRef.current;
    if (!head || !reaction || loading) return;
    try {
      if (reaction.mood) {
        head.setMood(reaction.mood);
        setMood(reaction.mood);
      }
      if (reaction.gesture) {
        head.playGesture(reaction.gesture, 3.2, mirrorGesture);
        setLastCueLabel(`Gesture: ${reaction.gesture}`);
      }
      if (reaction.emoji) {
        void head.speakEmoji(reaction.emoji);
        setLastCueLabel(`Expression: ${reaction.emoji}`);
      }
      if (reaction.speakText) {
        const roman = romanizeForLipSync(reaction.speakText);
        if (roman) {
          void head.speakText(roman, { avatarMute: true, lipsyncLang: "en" });
        }
      }
    } catch {
      // Ignore concurrent animation edge cases
    }
  }, [reaction, loading, mirrorGesture]);

  const handleToggleMotion = () => {
    const head = headRef.current;
    if (!head) return;
    if (isPausedMotion) {
      head.start();
      setIsPausedMotion(false);
    } else {
      head.stop();
      setIsPausedMotion(true);
    }
  };

  const triggerGesture = (id: string, label: string) => {
    const head = headRef.current;
    if (!head) return;
    if (isPausedMotion) {
      head.start();
      setIsPausedMotion(false);
    }
    head.playGesture(id, 3.5, mirrorGesture);
    setLastCueLabel(`Gesture: ${label}`);
  };

  const triggerMood = (id: string, label: string) => {
    const head = headRef.current;
    if (!head) return;
    head.setMood(id);
    setMood(id);
    setLastCueLabel(`Mood: ${label}`);
  };

  const triggerEmoji = (em: string) => {
    const head = headRef.current;
    if (!head) return;
    if (isPausedMotion) {
      head.start();
      setIsPausedMotion(false);
    }
    void head.speakEmoji(em);
    setLastCueLabel(`Emoji: ${em}`);
  };

  const triggerPoseOrAnim = async (item: (typeof AVATAR_POSES)[number]) => {
    const head = headRef.current;
    if (!head) return;
    if (isPausedMotion) {
      head.start();
      setIsPausedMotion(false);
    }
    setLastCueLabel(`Motion: ${item.label}`);
    try {
      if (item.kind === "anim") {
        await head.playAnimation(item.target, null, 8);
      } else {
        await head.playPose(item.target, null, 6);
      }
    } catch {
      setLastCueLabel(`Could not run ${item.label}`);
    }
  };

  const resetPoseAndGesture = () => {
    const head = headRef.current;
    if (!head) return;
    head.stopGesture();
    head.stopAnimation();
    void head.playPose("straight", null, 4);
    head.setMood("happy");
    setMood("happy");
    setLastCueLabel("Reset to Straight 🙏");
  };

  return (
    <div className="mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-orange-500/25 bg-gradient-to-b from-[#131628] via-[#0d101d] to-[#090a10] shadow-2xl">
      {/* 3D WebGL Canvas Stage */}
      <div className="relative h-[320px] w-full sm:h-[360px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(249,115,22,0.18),rgba(6,182,212,0.08)_45%,transparent_72%)]"
        />

        {/* Mount target for Three.js TalkingHead */}
        <div
          ref={mountRef}
          aria-label={`${activePersona.label} 3D interactive voice avatar`}
          className="h-full w-full cursor-grab active:cursor-grabbing"
        />

        {/* Top HUD Pill Bar */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/15 bg-black/75 px-2.5 py-1 text-xs backdrop-blur-md">
            <UserRound className="h-3.5 w-3.5 shrink-0 text-orange-300" aria-hidden="true" />
            <label htmlFor={characterSelectId} className="sr-only">
              Switch 3D avatar character
            </label>
            <select
              id={characterSelectId}
              name="avatar_persona"
              value={personaId}
              onChange={(e) => setPersonaId(e.target.value)}
              className="hud-avatar-select rounded-md bg-transparent py-0.5 pr-1 text-xs font-semibold text-white hover:bg-white/10 focus:outline-none"
            >
              {AVATAR_PERSONAS.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#121420] text-white">
                  {p.emoji} {p.label}
                </option>
              ))}
            </select>
            <span className="hidden text-zinc-400 sm:inline">• {lastCueLabel}</span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/15 bg-black/65 p-1 backdrop-blur-md">
            {CAMERA_VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewMode(v.id)}
                className={`rounded-lg px-2 py-0.5 text-[11px] font-medium transition ${
                  viewMode === v.id
                    ? "bg-orange-600 text-white"
                    : "text-zinc-300 hover:bg-white/10"
                }`}
              >
                {v.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleToggleMotion}
              className="ml-1 inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-white/10"
            >
              {isPausedMotion ? (
                <>
                  <Play className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                  <span>Play</span>
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  <span>Pause</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={resetPoseAndGesture}
              aria-label="Reset avatar pose"
              title="Reset pose & expression"
              className="rounded-lg border border-white/15 bg-white/5 p-1 text-zinc-300 hover:bg-white/10"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 px-4 text-center backdrop-blur-sm">
            <Sparkles className="h-6 w-6 animate-pulse text-orange-400" aria-hidden="true" />
            <p className="text-xs font-semibold text-white">
              Loading {activePersona.label} 3D Avatar ({loadPct}%)...
            </p>
            <div className="h-1.5 w-44 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full bg-orange-500 transition-all"
                style={{ width: `${loadPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Fallback Error Banner */}
        {loadError && (
          <div
            role="alert"
            className="absolute inset-x-4 bottom-3 rounded-xl border border-red-500/40 bg-red-950/85 px-3 py-2 text-xs text-red-100"
          >
            {loadError}
          </div>
        )}

        {/* Quick Overlay Action Strip (Namaste / Thumb Up / OK / Yes / No) */}
        {!loading && !loadError && (
          <div className="pointer-events-auto absolute bottom-2.5 left-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => triggerGesture("namaste", "Namaste")}
              className="rounded-full border border-orange-400/40 bg-black/70 px-2.5 py-1 text-xs text-orange-100 backdrop-blur hover:bg-orange-500/30"
            >
              🙏 Namaste
            </button>
            <button
              type="button"
              onClick={() => triggerGesture("thumbup", "Thumb Up")}
              className="rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-xs text-zinc-100 backdrop-blur hover:bg-white/15"
            >
              👍 Badhiya
            </button>
            <button
              type="button"
              onClick={() => triggerEmoji("yes")}
              className="rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-xs text-zinc-100 backdrop-blur hover:bg-white/15"
            >
              Nod Haan
            </button>
            <button
              type="button"
              onClick={() => triggerEmoji("no")}
              className="rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-xs text-zinc-100 backdrop-blur hover:bg-white/15"
            >
              Shake Na
            </button>
          </div>
        )}
      </div>

      {/* Interactive Controls Studio Bar: Gestures, Emojis, Moods, Poses & 6 Characters */}
      <div className="border-t border-white/10 bg-black/50 px-3 py-2.5 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Avatar Controls">
            {(
              [
                { id: "gestures", label: "Gestures (8)" },
                { id: "emojis", label: "Emojis (25)" },
                { id: "moods", label: "Moods (8)" },
                { id: "poses", label: "Poses & Dance (12)" },
                { id: "characters", label: "Characters (6)" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={drawerTab === tab.id}
                onClick={() => setDrawerTab(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  drawerTab === tab.id
                    ? "bg-orange-600 text-white"
                    : "bg-white/5 text-zinc-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {drawerTab === "gestures" && (
            <button
              type="button"
              aria-pressed={mirrorGesture}
              onClick={() => setMirrorGesture((m) => !m)}
              className={`rounded-lg border px-2 py-1 text-[11px] font-mono ${
                mirrorGesture
                  ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                  : "border-white/15 bg-white/5 text-zinc-300"
              }`}
            >
              Mirror {mirrorGesture ? "ON" : "OFF"}
            </button>
          )}
        </div>

        {/* Active Drawer Content */}
        {drawerTab === "gestures" && (
          <div className="flex flex-wrap gap-1.5">
            {AVATAR_GESTURES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => triggerGesture(g.id, g.label)}
                className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-zinc-200 hover:border-orange-400/50 hover:bg-orange-500/15"
              >
                {g.emoji} {g.label}
              </button>
            ))}
          </div>
        )}

        {drawerTab === "emojis" && (
          <div className="flex flex-wrap gap-1.5">
            {AVATAR_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                aria-label={`Express ${em}`}
                onClick={() => triggerEmoji(em)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-base hover:border-orange-400/50 hover:bg-orange-500/20"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {drawerTab === "moods" && (
          <div className="flex flex-wrap gap-1.5">
            {AVATAR_MOODS.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={mood === m.id}
                onClick={() => triggerMood(m.id, m.label)}
                className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                  mood === m.id
                    ? "border-orange-400 bg-orange-600/30 text-white"
                    : "border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                }`}
              >
                {m.emoji} {m.label}
              </button>
            ))}
          </div>
        )}

        {drawerTab === "poses" && (
          <div className="flex flex-wrap gap-1.5">
            {AVATAR_POSES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => void triggerPoseOrAnim(p)}
                className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-zinc-200 hover:border-cyan-400/50 hover:bg-cyan-500/15"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {drawerTab === "characters" && (
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-6">
            {AVATAR_PERSONAS.map((p) => {
              const selected = personaId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPersonaId(p.id)}
                  className={`flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition ${
                    selected
                      ? "border-orange-400 bg-orange-600/25 text-white"
                      : "border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                  }`}
                >
                  <span className="text-xs font-semibold">
                    {p.emoji} {p.label}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">{p.roleTag}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
