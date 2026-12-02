"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Pause, Play, RotateCcw, SlidersHorizontal, Sparkles, Volume2 } from "lucide-react";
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
  personaId?: string;
  onPersonaChange?: (id: string) => void;
  onHearCharacter?: (id: string) => void;
  onSwitchToWaveform?: () => void;
}

export function Avatar3DStage({
  stage,
  reaction,
  personaId: controlledPersonaId,
  onPersonaChange,
  onHearCharacter,
  onSwitchToWaveform,
}: Avatar3DStageProps) {
  const characterSelectId = useId();
  const studioPopoverId = useId();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<TalkingHeadInstance | null>(null);
  const loadedPersonaRef = useRef<string | null>(null);
  const loadSeqRef = useRef<number>(0);
  const hasSwitchedRef = useRef<boolean>(false);
  const onHearRef = useRef(onHearCharacter);
  onHearRef.current = onHearCharacter;

  const [internalPersonaId, setInternalPersonaId] = useState<string>("Riya");
  const personaId = controlledPersonaId ?? internalPersonaId;
  const setPersonaId = (id: string) => {
    hasSwitchedRef.current = true;
    setInternalPersonaId(id);
    onPersonaChange?.(id);
  };
  const [viewMode, setViewMode] = useState<string>("upper");
  const viewModeRef = useRef<string>("upper");
  const [mood, setMood] = useState<string>("happy");
  const [mirrorGesture, setMirrorGesture] = useState<boolean>(false);
  const [isPausedMotion, setIsPausedMotion] = useState<boolean>(false);
  const [loadPct, setLoadPct] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusCue, setStatusCue] = useState<string>("READY");

  const activePersona =
    AVATAR_PERSONAS.find((p) => p.id === personaId) || AVATAR_PERSONAS[0];

  const loadSelectedAvatar = useCallback(
    async (head: TalkingHeadInstance, persona = activePersona) => {
      const seq = ++loadSeqRef.current;
      setLoading(true);
      setLoadPct(5);
      setLoadError(null);
      try {
        let lastErr: unknown = null;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            await head.showAvatar(persona.config, (ev) => {
              if (seq !== loadSeqRef.current) return;
              if (ev.lengthComputable && ev.total > 0) {
                setLoadPct(Math.max(5, Math.min(99, Math.round((ev.loaded / ev.total) * 100))));
              }
            });
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
            if (attempt === 0 && seq === loadSeqRef.current) {
              await new Promise((r) => setTimeout(r, 450));
            }
          }
        }
        if (lastErr) throw lastErr;
        if (seq !== loadSeqRef.current) return;
        loadedPersonaRef.current = persona.id;
        setMood(persona.config.avatarMood || "happy");
        head.setView(viewModeRef.current);
        head.playGesture("namaste", 2.4);
        setStatusCue("READY");
        if (hasSwitchedRef.current) {
          onHearRef.current?.(persona.id);
        }
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        console.error("Failed to load 3D avatar:", err);
        setLoadError("WebGL 3D avatar unavailable.");
      } finally {
        if (seq === loadSeqRef.current) {
          setLoading(false);
          setLoadPct(100);
        }
      }
    },
    [activePersona]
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
          lightAmbientIntensity: 2.2,
          lightDirectIntensity: 28,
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
          setLoadError("WebGL engine unavailable.");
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
    viewModeRef.current = viewMode;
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
        setStatusCue("LISTENING");
      } else if (stage === "processing") {
        void head.speakEmoji("🤔");
        setStatusCue("THINKING");
      } else if (stage === "speaking") {
        setStatusCue("SPEAKING");
      } else {
        setStatusCue("READY");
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
        setStatusCue(reaction.gesture.toUpperCase());
      }
      if (reaction.emoji) {
        void head.speakEmoji(reaction.emoji);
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
    setStatusCue(label.toUpperCase());
  };

  const triggerMood = (id: string, label: string) => {
    const head = headRef.current;
    if (!head) return;
    head.setMood(id);
    setMood(id);
    setStatusCue(label.toUpperCase());
  };

  const triggerEmoji = (em: string) => {
    const head = headRef.current;
    if (!head) return;
    if (isPausedMotion) {
      head.start();
      setIsPausedMotion(false);
    }
    void head.speakEmoji(em);
    setStatusCue(em);
  };

  const triggerPoseOrAnim = async (item: (typeof AVATAR_POSES)[number]) => {
    const head = headRef.current;
    if (!head) return;
    if (isPausedMotion) {
      head.start();
      setIsPausedMotion(false);
    }
    setStatusCue(item.label.toUpperCase());
    try {
      if (item.kind === "anim") {
        await head.playAnimation(item.target, null, 8);
      } else {
        await head.playPose(item.target, null, 6);
      }
    } catch {
      setStatusCue("READY");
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
    setStatusCue("READY");
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#050507]">
      {/* Architectural Obsidian Gallery Spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_58%_at_50%_40%,rgba(214,195,165,0.11)_0%,rgba(255,255,255,0.035)_34%,#050507_78%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#050507] via-[#050507]/65 to-transparent"
      />

      {/* Edge-to-Edge Interactive WebGL 3D Avatar */}
      <div
        ref={mountRef}
        aria-label={`${activePersona.label} 3D interactive voice avatar`}
        className="relative z-10 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Quiet Corner Stage HUD (below global header bar) */}
      <div className="pointer-events-none absolute inset-x-5 top-[72px] z-20 flex items-start justify-between gap-2 sm:inset-x-8 sm:top-[82px]">
        <div className="pointer-events-auto flex flex-col items-start gap-1.5">
          <div className="flex items-center gap-2">
            <label htmlFor={characterSelectId} className="sr-only">
              Switch 3D avatar persona
            </label>
            <select
              id={characterSelectId}
              name="avatar_persona"
              value={personaId}
              onChange={(e) => setPersonaId(e.target.value)}
              className="hud-avatar-select rounded-full border border-white/15 bg-black/45 px-3.5 py-1.5 text-[11px] uppercase tracking-[0.2em] text-white backdrop-blur-xl transition hover:border-[#d6c3a5]/60 focus:outline-none"
            >
              {AVATAR_PERSONAS.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#0e0e12] text-white">
                  {p.label}
                </option>
              ))}
            </select>

            {onHearCharacter && (
              <button
                type="button"
                onClick={() => onHearCharacter(activePersona.id)}
                title={`Hear ${activePersona.label} (${activePersona.voice.voiceLabel})`}
                aria-label={`Hear ${activePersona.label} character voice`}
                className="ghost-pill inline-flex items-center gap-1.5 bg-black/45 px-3 py-1.5 text-[10px] font-light uppercase tracking-[0.2em] backdrop-blur-xl"
              >
                <Volume2 className="h-3 w-3 text-[#d6c3a5]" aria-hidden="true" />
                <span>{activePersona.voice.voiceLabel.split(" ")[0]}</span>
              </button>
            )}
          </div>
          {!loading && !loadError && (
            <span className="pl-2 font-mono text-[9px] uppercase tracking-[0.28em] text-zinc-500">
              {statusCue}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMotion}
            className="ghost-pill inline-flex items-center gap-1.5 bg-black/45 px-3 py-1.5 text-[10px] font-light uppercase tracking-[0.22em] backdrop-blur-xl"
          >
            {isPausedMotion ? (
              <>
                <Play className="h-3 w-3 text-[#d6c3a5]" aria-hidden="true" />
                <span>Play</span>
              </>
            ) : (
              <>
                <Pause className="h-3 w-3 text-[#d6c3a5]" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            {...({ popovertarget: studioPopoverId } as Record<string, string>)}
            className="ghost-pill inline-flex items-center gap-1.5 bg-black/45 px-3.5 py-1.5 text-[10px] font-light uppercase tracking-[0.22em] backdrop-blur-xl"
          >
            <SlidersHorizontal className="h-3 w-3 text-[#d6c3a5]" aria-hidden="true" />
            <span>Studio</span>
            <ChevronDown className="h-3 w-3 opacity-70" aria-hidden="true" />
          </button>

          {/* Popover Drawer Holding All Gestures, Emojis, Moods, Poses & Views */}
          <div
            id={studioPopoverId}
            {...({ popover: "auto" } as Record<string, string>)}
            className="atelier-dropdown-end max-h-[72vh] w-[min(92vw,350px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#0c0c10]/95 p-4 text-left text-zinc-100 shadow-2xl backdrop-blur-2xl"
          >
            <div className="space-y-4">
              {/* Camera & Reset */}
              <div>
                <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                  <span>Camera &amp; Stage</span>
                  <div className="flex items-center gap-2">
                    {onSwitchToWaveform && (
                      <button
                        type="button"
                        onClick={onSwitchToWaveform}
                        className="text-[10px] uppercase tracking-[0.18em] text-[#d6c3a5] hover:underline"
                      >
                        Waveform
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={resetPoseAndGesture}
                      className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-zinc-300 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Reset
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CAMERA_VIEWS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setViewMode(v.id)}
                      className={`rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] transition ${
                        viewMode === v.id
                          ? "border-[#d6c3a5] bg-[#d6c3a5]/15 text-white"
                          : "border-white/15 text-zinc-400 hover:text-white"
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Gestures */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                  <span>Gestures</span>
                  <button
                    type="button"
                    aria-pressed={mirrorGesture}
                    onClick={() => setMirrorGesture((m) => !m)}
                    className={`text-[10px] uppercase tracking-[0.16em] ${
                      mirrorGesture ? "text-[#d6c3a5]" : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    Mirror: {mirrorGesture ? "On" : "Off"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_GESTURES.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => triggerGesture(g.id, g.label)}
                      className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-zinc-200 hover:border-[#d6c3a5]"
                    >
                      {g.emoji} {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Expressions / Emojis */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                  <span>Expressions</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => triggerEmoji("yes")}
                      className="text-zinc-300 hover:text-white"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerEmoji("no")}
                      className="text-zinc-300 hover:text-white"
                    >
                      No
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {AVATAR_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      aria-label={`Express ${em}`}
                      onClick={() => triggerEmoji(em)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-sm hover:border-[#d6c3a5] hover:bg-white/10"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              {/* Moods */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                  Moods
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_MOODS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={mood === m.id}
                      onClick={() => triggerMood(m.id, m.label)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                        mood === m.id
                          ? "border-[#d6c3a5] bg-[#d6c3a5]/15 text-white"
                          : "border-white/15 text-zinc-300 hover:text-white"
                      }`}
                    >
                      {m.emoji} {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Poses & Motions */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                  Poses &amp; Motion
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_POSES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void triggerPoseOrAnim(p)}
                      className="rounded-full border border-white/15 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-zinc-300 hover:border-[#d6c3a5] hover:text-white"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Minimal Progress Indicator */}
      {loading && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#050507]/90 px-4 backdrop-blur-sm">
          <Sparkles className="h-5 w-5 animate-pulse text-[#d6c3a5]" aria-hidden="true" />
          <p className="text-[11px] font-light uppercase tracking-[0.28em] text-zinc-300">
            {activePersona.label} · {loadPct}%
          </p>
          <div className="h-[1px] w-36 overflow-hidden bg-white/15">
            <div className="h-full bg-[#d6c3a5] transition-all" style={{ width: `${loadPct}%` }} />
          </div>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="fixed bottom-28 left-1/2 z-30 -translate-x-1/2 rounded-full border border-white/20 bg-black/80 px-4 py-1.5 text-xs text-zinc-300 backdrop-blur-xl"
        >
          {loadError}
        </div>
      )}
    </div>
  );
}
