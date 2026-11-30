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
        setLastCueLabel(`${persona.label} ready 🙏`);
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
          lightAmbientIntensity: 2.3,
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

  useEffect(() => {
    const head = headRef.current;
    if (!head || loadedPersonaRef.current === activePersona.id) return;
    void loadSelectedAvatar(head, activePersona);
  }, [activePersona, loadSelectedAvatar]);

  useEffect(() => {
    const head = headRef.current;
    if (!head || loading) return;
    try {
      head.setView(viewMode);
    } catch {
      // Ignore view transition while model swaps
    }
  }, [viewMode, loading]);

  useEffect(() => {
    const head = headRef.current;
    if (!head || loading) return;
    try {
      if (stage === "listening") {
        head.lookAtCamera(3500);
        head.setMood("neutral");
        setLastCueLabel("Listening...");
      } else if (stage === "processing") {
        void head.speakEmoji("🤔");
        setLastCueLabel("Parsing khata...");
      }
    } catch {
      // Safe fallback
    }
  }, [stage, loading]);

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
        setLastCueLabel(`Mood: ${reaction.emoji}`);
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
    setLastCueLabel(label);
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
    setLastCueLabel(`Express ${em}`);
  };

  const triggerPoseOrAnim = async (item: (typeof AVATAR_POSES)[number]) => {
    const head = headRef.current;
    if (!head) return;
    if (isPausedMotion) {
      head.start();
      setIsPausedMotion(false);
    }
    setLastCueLabel(item.label);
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
    setLastCueLabel("Reset Straight 🙏");
  };

  return (
    <div className="w-full overflow-hidden rounded-xl border-[1.5px] border-zinc-900 bg-[#EFE8DA]">
      {/* Warm Daylight 3D WebGL Studio Canvas */}
      <div className="relative h-[290px] w-full sm:h-[320px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#FFFDF9_0%,#EFE8DA_58%,#E3D9C4_100%)]"
        />

        <div
          ref={mountRef}
          aria-label={`${activePersona.label} 3D interactive voice avatar`}
          className="relative z-10 h-full w-full cursor-grab active:cursor-grabbing"
        />

        {/* Top HUD Pill Bar with Integrated Character Switcher */}
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-20 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-lg border-[1.5px] border-zinc-900 bg-[#FFFDF8]/95 px-2 py-1 text-xs shadow-[2px_2px_0_#18181B]">
            <UserRound className="h-3.5 w-3.5 shrink-0 text-[#c83718]" aria-hidden="true" />
            <label htmlFor={characterSelectId} className="sr-only">
              Switch 3D avatar character
            </label>
            <select
              id={characterSelectId}
              name="avatar_persona"
              value={personaId}
              onChange={(e) => setPersonaId(e.target.value)}
              className="hud-avatar-select rounded bg-transparent pr-1 text-xs font-bold text-zinc-900 focus:outline-none"
            >
              {AVATAR_PERSONAS.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#FFFDF8] text-zinc-900">
                  {p.emoji} {p.label}
                </option>
              ))}
            </select>
            <span className="hidden font-mono text-[11px] text-zinc-600 sm:inline">
              • {lastCueLabel}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border-[1.5px] border-zinc-900 bg-[#FFFDF8]/95 p-1 shadow-[2px_2px_0_#18181B]">
            {CAMERA_VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewMode(v.id)}
                className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition ${
                  viewMode === v.id
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-700 hover:bg-zinc-200/70"
                }`}
              >
                {v.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleToggleMotion}
              className="ml-0.5 inline-flex items-center gap-1 rounded border border-zinc-900/30 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-zinc-900 hover:bg-zinc-100"
            >
              {isPausedMotion ? (
                <>
                  <Play className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                  <span>Play</span>
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3 text-[#c83718]" aria-hidden="true" />
                  <span>Pause</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={resetPoseAndGesture}
              aria-label="Reset avatar pose"
              title="Reset pose & mood"
              className="rounded border border-zinc-900/30 bg-white p-1 text-zinc-800 hover:bg-zinc-100"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-[#F7F2E8]/90 px-4 text-center backdrop-blur-sm">
            <Sparkles className="h-5 w-5 animate-pulse text-[#c83718]" aria-hidden="true" />
            <p className="font-mono text-xs font-bold text-zinc-900">
              Loading {activePersona.label} ({loadPct}%)...
            </p>
            <div className="h-2 w-44 overflow-hidden rounded-full border border-zinc-900 bg-white">
              <div
                className="h-full bg-[#c83718] transition-all"
                style={{ width: `${loadPct}%` }}
              />
            </div>
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="absolute inset-x-3 bottom-3 z-30 rounded-lg border-[1.5px] border-red-900 bg-red-100 px-3 py-2 text-xs font-semibold text-red-950"
          >
            {loadError}
          </div>
        )}

        {/* Quick Gesture Stamps */}
        {!loading && !loadError && (
          <div className="pointer-events-auto absolute bottom-2.5 left-2.5 z-20 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => triggerGesture("namaste", "Namaste")}
              className="rounded-md border-[1.5px] border-zinc-900 bg-[#FFFDF8]/95 px-2 py-0.5 text-[11px] font-bold text-zinc-900 shadow-[2px_2px_0_#18181B] hover:bg-orange-100"
            >
              🙏 Namaste
            </button>
            <button
              type="button"
              onClick={() => triggerGesture("thumbup", "Badhiya")}
              className="rounded-md border-[1.5px] border-zinc-900 bg-[#FFFDF8]/95 px-2 py-0.5 text-[11px] font-bold text-zinc-900 shadow-[2px_2px_0_#18181B] hover:bg-emerald-100"
            >
              👍 Badhiya
            </button>
            <button
              type="button"
              onClick={() => triggerEmoji("yes")}
              className="rounded-md border-[1.5px] border-zinc-900 bg-[#FFFDF8]/95 px-2 py-0.5 text-[11px] font-semibold text-zinc-900 hover:bg-zinc-100"
            >
              Haan
            </button>
            <button
              type="button"
              onClick={() => triggerEmoji("no")}
              className="rounded-md border-[1.5px] border-zinc-900 bg-[#FFFDF8]/95 px-2 py-0.5 text-[11px] font-semibold text-zinc-900 hover:bg-zinc-100"
            >
              Na
            </button>
          </div>
        )}
      </div>

      {/* Tactile Parchment Controls Dock */}
      <div className="border-t-[1.5px] border-zinc-900 bg-[#FFFDF8] px-3 py-2 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Avatar Controls">
            {(
              [
                { id: "gestures", label: "Gestures" },
                { id: "emojis", label: "Emojis" },
                { id: "moods", label: "Moods" },
                { id: "poses", label: "Poses & Dance" },
                { id: "characters", label: "All 6 Avatars" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={drawerTab === tab.id}
                onClick={() => setDrawerTab(tab.id)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                  drawerTab === tab.id
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900 hover:text-zinc-900"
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
              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                mirrorGesture
                  ? "border-zinc-900 bg-[#fde6dc] text-[#9a2810]"
                  : "border-zinc-300 bg-white text-zinc-700"
              }`}
            >
              Mirror {mirrorGesture ? "ON" : "OFF"}
            </button>
          )}
        </div>

        {drawerTab === "gestures" && (
          <div className="flex flex-wrap gap-1">
            {AVATAR_GESTURES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => triggerGesture(g.id, g.label)}
                className="rounded-md border border-zinc-900/25 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-900 hover:border-zinc-900 hover:bg-[#fde6dc]"
              >
                {g.emoji} {g.label}
              </button>
            ))}
          </div>
        )}

        {drawerTab === "emojis" && (
          <div className="flex flex-wrap gap-1">
            {AVATAR_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                aria-label={`Express ${em}`}
                onClick={() => triggerEmoji(em)}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-900/25 bg-white text-sm hover:border-zinc-900 hover:bg-orange-100"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {drawerTab === "moods" && (
          <div className="flex flex-wrap gap-1">
            {AVATAR_MOODS.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={mood === m.id}
                onClick={() => triggerMood(m.id, m.label)}
                className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                  mood === m.id
                    ? "border-zinc-900 bg-[#c83718] text-white"
                    : "border-zinc-900/25 bg-white text-zinc-900 hover:border-zinc-900"
                }`}
              >
                {m.emoji} {m.label}
              </button>
            ))}
          </div>
        )}

        {drawerTab === "poses" && (
          <div className="flex flex-wrap gap-1">
            {AVATAR_POSES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => void triggerPoseOrAnim(p)}
                className="rounded-md border border-zinc-900/25 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-900 hover:border-zinc-900 hover:bg-sky-100"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {drawerTab === "characters" && (
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {AVATAR_PERSONAS.map((p) => {
              const selected = personaId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPersonaId(p.id)}
                  className={`flex flex-col items-start rounded-md border px-2 py-1 text-left transition ${
                    selected
                      ? "border-zinc-900 bg-[#fde6dc] text-zinc-950 shadow-[2px_2px_0_#18181B]"
                      : "border-zinc-300 bg-white text-zinc-800 hover:border-zinc-900"
                  }`}
                >
                  <span className="text-[11px] font-bold">
                    {p.emoji} {p.label}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-600">{p.roleTag}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
