"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  BookOpen,
  Bot,
  Cpu,
  FileText,
  Menu,
  RefreshCw,
  RotateCcw,
  Settings,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { UnifiedVoiceBar } from "@/components/UnifiedVoiceBar";
import type { AvatarReactionCue } from "@/components/Avatar3DStage";
import { getPersonaById } from "@/lib/avatar/avatarConfig";
import { BentoTabs, type AppTab } from "@/components/BentoTabs";
import { InvoiceModal } from "@/components/InvoiceModal";
import { BatchPreviewDialog } from "@/components/BatchPreviewDialog";
import { StoreSettingsModal } from "@/components/StoreSettingsModal";
import {
  ApiError,
  WS_BASE,
  approveAgentAction,
  clearOfflineQueue,
  deleteEntry,
  enqueueOfflineVoice,
  fetchAgents,
  fetchBriefing,
  fetchCustomers,
  fetchDashboard,
  fetchEntries,
  fetchForecast,
  fetchGstReport,
  fetchHealth,
  fetchInvoice,
  flushOfflineQueue,
  formatINR,
  getOfflineQueue,
  postBatchEntries,
  postScanSample,
  postVoiceText,
  preloadCharacterGreetings,
  rejectAgentAction,
  remindCustomer,
  resetDemoData,
  settleCustomer,
  speakAsCharacter,
  stopAllSpeech,
  toggleAgentStatus,
  triggerAgentHeartbeat,
  updateAgentBudget,
} from "@/lib/api";
import { playTransactionChime } from "@/lib/sound";
import type {
  AgentsResponse,
  CustomerRecord,
  DashboardStats,
  ForecastData,
  GstInvoice,
  GstReport,
  LedgerEntry,
  ParsedVoiceEntities,
  VoiceStage,
} from "@/lib/types";

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface ToastState {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
  onUndo?: () => Promise<void>;
}

const TABS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "khata", label: "Ledger", icon: BookOpen },
  { id: "udhari", label: "Udhaar", icon: Users },
  { id: "gst", label: "GST", icon: FileText },
  { id: "forecast", label: "Forecast", icon: TrendingUp },
  { id: "agents", label: "Agents", icon: Bot },
  { id: "engine", label: "Engine", icon: Cpu },
];

export default function VoiceKhataPage() {
  const menuPopoverId = useId();
  const menuPopoverRef = useRef<HTMLDivElement>(null);
  const closeMenuPopover = useCallback(() => {
    try {
      (menuPopoverRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null)?.hidePopover?.();
    } catch {
      // Ignore if already closed
    }
  }, []);
  const [activeTab, setActiveTab] = useState<AppTab>("khata");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const openWorkspaceTab = useCallback(
    (tab: AppTab) => {
      setActiveTab(tab);
      setDrawerOpen(true);
      closeMenuPopover();
    },
    [closeMenuPopover]
  );

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);
  const [stage, setStage] = useState<VoiceStage>("idle");
  const [language, setLanguage] = useState<"hi-IN" | "en-IN">("hi-IN");
  const [isLoading, setIsLoading] = useState(true);
  const [transcript, setTranscript] = useState("");
  const [parsed, setParsed] = useState<ParsedVoiceEntities | null>(null);
  const [lastVoiceReply, setLastVoiceReply] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [offlineCount, setOfflineCount] = useState(0);
  const [backendMode, setBackendMode] = useState("Connecting...");
  const [partialError, setPartialError] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [gst, setGst] = useState<GstReport | null>(null);
  const [forecast, setForecast] = useState<ForecastData | null>(null);
  const [agentsData, setAgentsData] = useState<AgentsResponse | null>(null);

  const [activeInvoice, setActiveInvoice] = useState<GstInvoice | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [batchItems, setBatchItems] = useState<ParsedVoiceEntities[] | null>(null);
  const [batchTitle, setBatchTitle] = useState("Confirm Batch Entries");
  const [batchSaving, setBatchSaving] = useState(false);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [busyCustomerId, setBusyCustomerId] = useState<number | null>(null);
  const [busyAgentLogId, setBusyAgentLogId] = useState<number | null>(null);
  const [busyAgentSlug, setBusyAgentSlug] = useState<string | null>(null);
  const [syncVersion, setSyncVersion] = useState(0);
  const [personaId, setPersonaId] = useState<string>("Riya");
  const personaIdRef = useRef<string>("Riya");
  const [avatarReaction, setAvatarReaction] = useState<AvatarReactionCue | null>(null);

  useEffect(() => {
    personaIdRef.current = personaId;
  }, [personaId]);

  const activeTabRef = useRef<AppTab>("khata");
  const analyticsDirtyRef = useRef<{ gst: boolean; forecast: boolean }>({
    gst: true,
    forecast: true,
  });
  const audioLevelRef = useRef(0);
  const voiceInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioRafRef = useRef<number | null>(null);
  const finalTranscriptRef = useRef("");
  const liveTranscriptRef = useRef("");
  const ttsMutedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    ttsMutedRef.current = ttsMuted;
  }, [ttsMuted]);

  // Sync <html lang> with selected speech locale
  useEffect(() => {
    document.documentElement.lang = language === "hi-IN" ? "hi" : "en-IN";
  }, [language]);

  const triggerAvatarReaction = useCallback(
    (cue: Omit<AvatarReactionCue, "id">) => {
      setAvatarReaction({ id: Date.now() + Math.random(), ...cue });
    },
    []
  );

  const showToast = useCallback(
    (message: string, tone: ToastState["tone"] = "info", onUndo?: () => Promise<void>) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      const id = Date.now();
      setToast({ id, message, tone, onUndo });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, onUndo ? 6000 : 4000);
    },
    []
  );

  const maybeSpeak = useCallback(
    (text: string, onDone?: () => void, explicitPersonaId?: string) => {
      if (ttsMutedRef.current) {
        onDone?.();
        return;
      }
      speakAsCharacter(text, explicitPersonaId || personaIdRef.current, language, onDone);
    },
    [language]
  );

  const handleHearCharacter = useCallback(
    (targetId?: string) => {
      const pid = targetId || personaIdRef.current;
      const persona = getPersonaById(pid);
      const greeting = persona.voice.greeting;
      setLastVoiceReply(greeting);
      triggerAvatarReaction({
        gesture: "namaste",
        mood: "happy",
        emoji: "🙏",
        speakText: greeting,
      });
      setStage("speaking");
      speakAsCharacter(greeting, pid, persona.voice.lang, () => setStage("idle"));
    },
    [triggerAvatarReaction]
  );

  const handleHearReply = useCallback(() => {
    const pid = personaIdRef.current;
    const persona = getPersonaById(pid);
    const spoken = lastVoiceReply.trim() || persona.voice.greeting;
    triggerAvatarReaction({
      gesture: "ok",
      mood: "happy",
      emoji: "😊",
      speakText: spoken,
    });
    setStage("speaking");
    speakAsCharacter(spoken, pid, language, () => setStage("idle"));
  }, [language, lastVoiceReply, triggerAvatarReaction]);

  const loadAllData = useCallback(
    async (opts?: { includeHealth?: boolean; forceAnalytics?: boolean }) => {
      try {
        const synced = await flushOfflineQueue();
        if (synced > 0) {
          showToast(`Synced ${synced} offline voice entries!`, "success");
        }
      } catch {
        // Backend still unreachable
      }
      setOfflineCount(getOfflineQueue().length);

      const includeHealth = Boolean(opts?.includeHealth);
      const wantGst = Boolean(opts?.forceAnalytics) || activeTabRef.current === "gst";
      const wantForecast = Boolean(opts?.forceAnalytics) || activeTabRef.current === "forecast";

      analyticsDirtyRef.current = {
        gst: !wantGst,
        forecast: !wantForecast,
      };

      const [d, e, c, a, h, g, f] = await Promise.allSettled([
        fetchDashboard(),
        fetchEntries(),
        fetchCustomers(),
        fetchAgents(),
        includeHealth ? fetchHealth() : Promise.resolve(null),
        wantGst ? fetchGstReport() : Promise.resolve(null),
        wantForecast ? fetchForecast() : Promise.resolve(null),
      ]);

      const coreResults = [d, e, c, a];
      let coreSuccess = 0;

      if (h.status === "fulfilled" && h.value) {
        setBackendMode(h.value.mode);
      }
      if (d.status === "fulfilled") {
        setStats(d.value);
        coreSuccess += 1;
      }
      if (e.status === "fulfilled") {
        setEntries(e.value);
        coreSuccess += 1;
      }
      if (c.status === "fulfilled") {
        setCustomers(c.value);
        coreSuccess += 1;
      }
      if (a.status === "fulfilled") {
        setAgentsData(a.value);
        coreSuccess += 1;
      }
      if (g.status === "fulfilled" && g.value) {
        setGst(g.value);
      }
      if (f.status === "fulfilled" && f.value) {
        setForecast(f.value);
      }

      if (coreSuccess === 0) {
        setBackendMode("Offline Queue Mode (Local Storage)");
        setPartialError(true);
      } else {
        setPartialError(coreSuccess < coreResults.length);
      }
      setSyncVersion((v) => v + 1);
      setIsLoading(false);
    },
    [showToast]
  );

  // Lazily fetch GST / Forecast analytics only when those tabs are opened and data changed
  useEffect(() => {
    activeTabRef.current = activeTab;
    if (activeTab === "gst" && analyticsDirtyRef.current.gst) {
      fetchGstReport()
        .then((report) => {
          setGst(report);
          analyticsDirtyRef.current.gst = false;
        })
        .catch(() => {});
    } else if (activeTab === "forecast" && analyticsDirtyRef.current.forecast) {
      fetchForecast()
        .then((data) => {
          setForecast(data);
          analyticsDirtyRef.current.forecast = false;
        })
        .catch(() => {});
    }
  }, [activeTab]);

  // Register lightweight PWA app-shell service worker + online listener
  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    void loadAllData({ includeHealth: true });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const onOnline = () => {
      void loadAllData({ includeHealth: true });
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [loadAllData]);

  // Connect WebSocket with exponential backoff (paused when tab hidden)
  useEffect(() => {
    let unmounted = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connectWs = () => {
      if (unmounted || document.hidden) return;
      try {
        const ws = new WebSocket(`${WS_BASE}/ws/voice`);
        wsRef.current = ws;
        ws.onopen = () => {
          attempt = 0;
          if (!unmounted) setWsConnected(true);
        };
        ws.onclose = () => {
          if (unmounted) return;
          setWsConnected(false);
          const delay = Math.min(20000, 1500 * Math.pow(2, attempt)) + Math.random() * 500;
          attempt = Math.min(attempt + 1, 5);
          reconnectTimer = window.setTimeout(connectWs, delay);
        };
        ws.onerror = () => ws.close();
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === "error") {
              setStage("idle");
              playTransactionChime("error", ttsMutedRef.current);
              triggerAvatarReaction({ gesture: "thumbdown", emoji: "😬" });
              showToast(msg.detail || "Voice processing error", "error");
              return;
            }
            if (msg.type === "entities" && msg.parsed) {
              setParsed(msg.parsed);
            } else if (msg.type === "batch_preview" && msg.actions) {
              setStage("idle");
              setBatchTitle("Confirm Multi-Command Voice Entries");
              setBatchItems(msg.actions);
              triggerAvatarReaction({ gesture: "handup", mood: "happy", emoji: "🤔" });
              if (msg.response) {
                setLastVoiceReply(msg.response);
                maybeSpeak(msg.response);
              }
            } else if (msg.type === "entry_created" || msg.type === "query_result") {
              if (msg.stats) setStats(msg.stats);
              const hasWarn = Array.isArray(msg.warnings) && msg.warnings.length > 0;
              if (msg.entry) {
                const isSaleOrPay = msg.entry.entry_type === "sale" || msg.entry.entry_type === "payment";
                playTransactionChime(isSaleOrPay ? "sale" : "credit", ttsMutedRef.current);
                triggerAvatarReaction({
                  gesture: hasWarn ? "shrug" : isSaleOrPay ? "thumbup" : "ok",
                  mood: hasWarn ? "fear" : isSaleOrPay ? "happy" : "neutral",
                  emoji: hasWarn ? "😱" : isSaleOrPay ? "😊" : "👍",
                  speakText: msg.response,
                });
                const createdId = msg.entry.id;
                showToast(
                  `Logged: ${msg.entry.customer_name} • ${formatINR(msg.entry.total_amount)}`,
                  "success",
                  async () => {
                    await deleteEntry(createdId);
                    await loadAllData();
                  }
                );
              } else if (msg.response) {
                triggerAvatarReaction({ gesture: "ok", mood: "happy", speakText: msg.response });
              }
              if (msg.response) {
                setLastVoiceReply(msg.response);
                setStage("speaking");
                maybeSpeak(msg.response, () => setStage("idle"));
              } else {
                setStage("idle");
              }
              loadAllData();
            }
          } catch {
            setStage("idle");
          }
        };
      } catch {
        setWsConnected(false);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED)) {
        connectWs();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    connectWs();

    return () => {
      unmounted = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [loadAllData, maybeSpeak, showToast, triggerAvatarReaction]);

  const stopMicMeter = useCallback(() => {
    if (audioRafRef.current) window.cancelAnimationFrame(audioRafRef.current);
    audioRafRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    audioLevelRef.current = 0;
  }, []);

  const startMicMeter = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(buf);
        const avg = buf.reduce((a, b) => a + b, 0) / (buf.length * 255);
        audioLevelRef.current = Math.min(1, avg * 2.2);
        audioRafRef.current = window.requestAnimationFrame(tick);
      };
      tick();
    } catch {
      audioLevelRef.current = 0.45;
    }
  }, []);

  useEffect(() => {
    const warmTimer = window.setTimeout(() => {
      preloadCharacterGreetings();
    }, 1200);
    return () => {
      window.clearTimeout(warmTimer);
      stopMicMeter();
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      }
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [stopMicMeter]);

  const submitVoiceText = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;
      setTranscript(text);
      setStage("processing");

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: "voice_input",
            text,
            language,
            persona_id: personaIdRef.current,
          })
        );
        return;
      }

      try {
        const res = await postVoiceText(text, language, personaIdRef.current);
        if (res.type === "batch_preview" && res.actions) {
          setStage("idle");
          setBatchTitle("Confirm Multi-Command Voice Entries");
          setBatchItems(res.actions);
          if (res.response) {
            setLastVoiceReply(res.response);
            maybeSpeak(res.response);
          }
          return;
        }

        setParsed(res.parsed);
        if (res.stats) setStats(res.stats);
        if (res.entry) {
          const isSaleOrPay = res.entry.entry_type === "sale" || res.entry.entry_type === "payment";
          const hasWarn = Array.isArray(res.warnings) && res.warnings.length > 0;
          playTransactionChime(isSaleOrPay ? "sale" : "credit", ttsMutedRef.current);
          triggerAvatarReaction({
            gesture: hasWarn ? "shrug" : isSaleOrPay ? "thumbup" : "ok",
            mood: hasWarn ? "fear" : isSaleOrPay ? "happy" : "neutral",
            emoji: hasWarn ? "😱" : isSaleOrPay ? "😊" : "👍",
            speakText: res.response,
          });
          const createdId = res.entry.id;
          showToast(
            `Logged: ${res.entry.customer_name} • ${formatINR(res.entry.total_amount)}`,
            "success",
            async () => {
              await deleteEntry(createdId);
              await loadAllData();
            }
          );
        } else {
          triggerAvatarReaction({ gesture: "ok", mood: "happy", speakText: res.response });
        }
        setLastVoiceReply(res.response);
        setStage("speaking");
        maybeSpeak(res.response, () => setStage("idle"));
        await loadAllData();
      } catch (err) {
        setStage("idle");
        triggerAvatarReaction({ gesture: "thumbdown", emoji: "😬" });
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
          showToast(`Validation error: ${err.message}`, "error");
          return;
        }
        const nextQueue = enqueueOfflineVoice(text, language);
        setOfflineCount(nextQueue.length);
        showToast("Backend unreachable — queued locally for auto-sync.", "info");
      }
    },
    [language, loadAllData, maybeSpeak, showToast, triggerAvatarReaction]
  );

  const startVoiceCapture = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("Voice mic requires Chrome/Edge. Use quick Hinglish chips or text input!", "info");
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.onresult = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.onend = null;
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stale stop
      }
    }

    finalTranscriptRef.current = "";
    liveTranscriptRef.current = "";
    setTranscript("");
    setStage("listening");
    startMicMeter();

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language;
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const seg = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscriptRef.current += " " + seg;
        } else {
          interim += seg;
        }
      }
      const combined = (finalTranscriptRef.current + " " + interim).trim();
      liveTranscriptRef.current = combined;
      setTranscript(combined);
    };
    recognition.onerror = (ev) => {
      stopMicMeter();
      setStage("idle");
      if (ev.error === "not-allowed") {
        showToast("Microphone permission denied — allow mic access or type below.", "error");
      } else if (ev.error === "audio-capture") {
        showToast("No microphone hardware detected.", "error");
      }
    };
    recognition.onend = () => {
      stopMicMeter();
      const finalText = (finalTranscriptRef.current.trim() || liveTranscriptRef.current.trim());
      finalTranscriptRef.current = "";
      liveTranscriptRef.current = "";
      if (finalText) {
        submitVoiceText(finalText);
      } else {
        setStage((s) => (s === "listening" ? "idle" : s));
      }
    };
    recognitionRef.current = recognition;
    recognition.start();
  }, [language, showToast, startMicMeter, stopMicMeter, submitVoiceText]);

  const stopVoiceCapture = useCallback(() => {
    const pending = (finalTranscriptRef.current.trim() || liveTranscriptRef.current.trim());
    finalTranscriptRef.current = "";
    liveTranscriptRef.current = "";
    recognitionRef.current?.stop();
    stopMicMeter();
    if (pending) {
      submitVoiceText(pending);
    } else {
      setStage("idle");
    }
  }, [stopMicMeter, submitVoiceText]);

  const handleToggleMic = useCallback(() => {
    if (stage === "listening") {
      stopVoiceCapture();
    } else {
      startVoiceCapture();
    }
  }, [stage, startVoiceCapture, stopVoiceCapture]);

  // Global keyboard shortcuts (Ctrl+Space mic, / focus input, Escape cancel)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.code === "Space") {
        e.preventDefault();
        handleToggleMic();
      } else if (e.key === "/" && !inEditable) {
        e.preventDefault();
        voiceInputRef.current?.focus();
      } else if (e.key === "Escape") {
        if (stage === "listening") stopVoiceCapture();
        stopAllSpeech();
        setStage((s) => (s === "speaking" ? "idle" : s));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleToggleMic, stage, stopVoiceCapture]);

  const handleScanSample = async (mode: "khata" | "bill", file?: File) => {
    try {
      setStage("processing");
      const res = await postScanSample(mode, file);
      setStage("idle");
      setBatchTitle(file ? "Scanned Bill / Khata Items" : "Paper Khata Demo Scan");
      setBatchItems(res.actions);
    } catch {
      setStage("idle");
      showToast("Failed to scan bill/khata image.", "error");
    }
  };

  const handleSaveBatch = async (items: ParsedVoiceEntities[]) => {
    setBatchSaving(true);
    try {
      const res = await postBatchEntries(items);
      setBatchItems(null);
      setStats(res.dashboard);
      playTransactionChime("sale", ttsMutedRef.current);
      const reply = `${res.saved} entries ek saath khata mein save ho gayi!`;
      setLastVoiceReply(reply);
      maybeSpeak(reply);
      showToast(reply, "success");
      await loadAllData();
    } catch {
      showToast("Failed to save batch entries.", "error");
    } finally {
      setBatchSaving(false);
    }
  };

  const handleDeleteEntry = async (id: number) => {
    try {
      await deleteEntry(id);
      showToast("Entry deleted & balances recalculated.", "info");
      await loadAllData();
    } catch {
      showToast("Failed to delete entry — check backend connection.", "error");
    }
  };

  const handleSettleCustomer = async (id: number) => {
    setBusyCustomerId(id);
    try {
      const res = await settleCustomer(id);
      const msg = `${res.customer} ka ${formatINR(res.amount)} jama ho gaya!`;
      setLastVoiceReply(msg);
      triggerAvatarReaction({ gesture: "namaste", mood: "happy", emoji: "🤩", speakText: msg });
      playTransactionChime("sale", ttsMutedRef.current);
      maybeSpeak(msg);
      showToast(msg, "success");
      await loadAllData();
    } catch {
      triggerAvatarReaction({ gesture: "thumbdown", emoji: "😬" });
      showToast("Failed to settle customer payment.", "error");
    } finally {
      setBusyCustomerId(null);
    }
  };

  const handleRemindCustomer = async (id: number) => {
    setBusyCustomerId(id);
    try {
      const res = await remindCustomer(id);
      triggerAvatarReaction({ gesture: "handup", mood: "neutral", emoji: "👍" });
      showToast(`${res.tone} WhatsApp reminder logged for ${res.customer}`, "success");
      if (res.whatsapp_url) {
        window.open(res.whatsapp_url, "_blank", "noopener,noreferrer");
      }
      await loadAllData();
    } catch {
      showToast("Failed to send WhatsApp reminder.", "error");
    } finally {
      setBusyCustomerId(null);
    }
  };

  const handleApproveAgent = async (logId: number) => {
    setBusyAgentLogId(logId);
    try {
      const res = await approveAgentAction(logId);
      triggerAvatarReaction({ gesture: "thumbup", mood: "happy", emoji: "👍" });
      showToast("Agent action approved & dispatched!", "success");
      if (res.whatsapp_url) {
        window.open(res.whatsapp_url, "_blank", "noopener,noreferrer");
      }
      await loadAllData();
    } catch {
      showToast("Failed to approve agent action.", "error");
    } finally {
      setBusyAgentLogId(null);
    }
  };

  const handleRejectAgent = async (logId: number) => {
    setBusyAgentLogId(logId);
    try {
      await rejectAgentAction(logId);
      triggerAvatarReaction({ gesture: "shrug", emoji: "😏" });
      showToast("Agent alert dismissed.", "info");
      await loadAllData();
    } catch {
      showToast("Failed to dismiss agent alert.", "error");
    } finally {
      setBusyAgentLogId(null);
    }
  };

  const handleToggleAgent = async (slug: string, nextStatus: "active" | "paused") => {
    setBusyAgentSlug(slug);
    try {
      const res = await toggleAgentStatus(slug, nextStatus);
      triggerAvatarReaction({ gesture: nextStatus === "active" ? "ok" : "handup" });
      showToast(`${res.agent.name} ${nextStatus === "paused" ? "paused" : "resumed"}.`, "info");
      await loadAllData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Failed to update agent status.", "error");
    } finally {
      setBusyAgentSlug(null);
    }
  };

  const handleTriggerHeartbeat = async (slug: string) => {
    setBusyAgentSlug(slug);
    try {
      const res = await triggerAgentHeartbeat(slug);
      triggerAvatarReaction({ gesture: "ok", mood: "happy", emoji: "😊" });
      showToast(`${res.agent.name}: ${res.log.action_title}`, "success");
      await loadAllData();
    } catch (err) {
      triggerAvatarReaction({ gesture: "thumbdown", emoji: "😬" });
      showToast(err instanceof ApiError ? err.message : "Heartbeat failed to run.", "error");
    } finally {
      setBusyAgentSlug(null);
    }
  };

  const handleResetAgentBudget = async (slug: string, currentCap: number) => {
    setBusyAgentSlug(slug);
    try {
      const nextCap = Math.min(10000, currentCap + 100);
      const res = await updateAgentBudget(slug, nextCap, true);
      showToast(`${res.agent.name} budget reset & raised to ${nextCap} runs.`, "success");
      await loadAllData();
    } catch {
      showToast("Failed to reset agent budget.", "error");
    } finally {
      setBusyAgentSlug(null);
    }
  };

  const handleViewInvoice = async (entryId: number) => {
    try {
      const inv = await fetchInvoice(entryId);
      setActiveInvoice(inv);
    } catch {
      showToast("Invoices are generated for sales, credit, or invoice entries.", "error");
    }
  };

  const handleMorningBriefing = async () => {
    setBriefingLoading(true);
    try {
      const res = await fetchBriefing();
      setLastVoiceReply(res.briefing_text);
      triggerAvatarReaction({
        gesture: "namaste",
        mood: "happy",
        emoji: "🙏",
        speakText: res.briefing_text,
      });
      setStage("speaking");
      maybeSpeak(res.briefing_text, () => setStage("idle"));
    } catch {
      showToast("Could not generate morning briefing.", "error");
    } finally {
      setBriefingLoading(false);
    }
  };

  const handleResetDemo = async () => {
    if (typeof window !== "undefined" && !window.confirm("Reset demo kirana data back to starter balances?")) {
      return;
    }
    try {
      await resetDemoData();
      showToast("Demo kirana store reset to starter data.", "info");
      await loadAllData();
    } catch {
      showToast("Failed to reset demo data.", "error");
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveTab(TABS[(idx + 1) % TABS.length].id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
    }
  };

  const pendingApprovalsCount =
    agentsData?.logs.filter((l) => l.status === "awaiting_approval").length || 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative h-dvh w-screen overflow-hidden bg-[#050507] text-[#fafafa]">
        <a
          href="#main-content"
          className="visually-hidden fixed left-4 top-2 z-50 rounded-full border border-[#d6c3a5] bg-[#0e0e12] px-4 py-2 text-[11px] uppercase tracking-[0.2em] text-white"
        >
          Skip to content
        </a>

        {/* Fixed Rolls-Royce Atelier Top Header */}
        <header className="fixed inset-x-0 top-0 z-30 border-b border-white/[0.06] bg-gradient-to-b from-[#050507]/85 via-[#050507]/45 to-transparent backdrop-blur-md">
          <div className="mx-auto grid max-w-[1600px] grid-cols-3 items-center px-5 py-3.5 sm:px-8">
            {/* Left: Menu Dropdown */}
            <div className="flex items-center justify-start">
              <button
                type="button"
                {...({ popovertarget: menuPopoverId } as Record<string, string>)}
                aria-label="Open Atelier Menu"
                className="inline-flex items-center gap-2.5 text-[11px] font-light uppercase tracking-[0.28em] text-zinc-300 transition hover:text-white"
              >
                <Menu className="h-4 w-4 text-[#d6c3a5]" aria-hidden="true" />
                <span>Menu</span>
              </button>

              <div
                ref={menuPopoverRef}
                id={menuPopoverId}
                {...({ popover: "auto" } as Record<string, string>)}
                className="atelier-dropdown w-72 rounded-2xl border border-white/15 bg-[#0c0c10]/95 p-3 text-left text-xs text-zinc-200 shadow-2xl backdrop-blur-2xl"
              >
                <div className="px-3 py-1.5 text-[10px] uppercase tracking-[0.26em] text-zinc-500">
                  Workspace Drawers
                </div>
                <div className="space-y-0.5">
                  {TABS.map((t) => {
                    const Icon = t.icon;
                    const active = drawerOpen && activeTab === t.id;
                    const showBadge = t.id === "agents" && pendingApprovalsCount > 0;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openWorkspaceTab(t.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[11px] uppercase tracking-[0.2em] transition ${
                          active
                            ? "bg-white/[0.08] text-white"
                            : "text-zinc-400 hover:bg-white/[0.04] hover:text-white"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Icon className="h-3.5 w-3.5 text-[#d6c3a5]" aria-hidden="true" />
                          {t.label}
                        </span>
                        {showBadge && (
                          <span className="rounded-full bg-[#d6c3a5] px-1.5 py-0.5 text-[9px] font-semibold text-black">
                            {pendingApprovalsCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="my-2.5 border-t border-white/10" />

                <div className="px-3 py-1.5 text-[10px] uppercase tracking-[0.26em] text-zinc-500">
                  Atelier Controls
                </div>
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      closeMenuPopover();
                      void handleMorningBriefing();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[11px] uppercase tracking-[0.18em] text-zinc-300 hover:bg-white/[0.04] hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Volume2 className="h-3.5 w-3.5 text-[#d6c3a5]" aria-hidden="true" />
                      Briefing
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={ttsMuted}
                    onClick={() => {
                      const nextMuted = !ttsMuted;
                      setTtsMuted(nextMuted);
                      if (nextMuted) {
                        stopAllSpeech();
                        setStage((s) => (s === "speaking" ? "idle" : s));
                      }
                      closeMenuPopover();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[11px] uppercase tracking-[0.18em] text-zinc-300 hover:bg-white/[0.04] hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {ttsMuted ? (
                        <VolumeX className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-[#d6c3a5]" aria-hidden="true" />
                      )}
                      Voice Reply
                    </span>
                    <span className="text-[10px] text-zinc-500">{ttsMuted ? "Off" : "On"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLanguage((l) => (l === "hi-IN" ? "en-IN" : "hi-IN"));
                      closeMenuPopover();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[11px] uppercase tracking-[0.18em] text-zinc-300 hover:bg-white/[0.04] hover:text-white"
                  >
                    <span>Speech Locale</span>
                    <span className="text-[10px] text-[#d6c3a5]">{language}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeMenuPopover();
                      setSettingsOpen(true);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[11px] uppercase tracking-[0.18em] text-zinc-300 hover:bg-white/[0.04] hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Settings className="h-3.5 w-3.5 text-[#d6c3a5]" aria-hidden="true" />
                      Shop &amp; UPI
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeMenuPopover();
                      void handleResetDemo();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[11px] uppercase tracking-[0.18em] text-zinc-300 hover:bg-white/[0.04] hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <RotateCcw className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                      Reset Demo
                    </span>
                  </button>
                </div>

                <div className="mt-2.5 border-t border-white/10 px-3 pt-2 text-[10px] tracking-[0.16em] text-zinc-500">
                  {backendMode}
                </div>
              </div>
            </div>

            {/* Center: Couture Serif Brand Wordmark */}
            <div className="text-center">
              <div className="font-editorial text-sm font-light uppercase tracking-[0.44em] text-[#f5f2eb] sm:text-base">
                VoiceKhata
              </div>
            </div>

            {/* Right: Ledger Drawer Trigger + Subtle Live Dot */}
            <div className="flex items-center justify-end gap-3 text-[10px] uppercase tracking-[0.24em] text-zinc-400">
              <button
                type="button"
                onClick={() => setDrawerOpen((o) => !o)}
                className="ghost-pill relative inline-flex items-center gap-2 px-3.5 py-1 text-[10px] font-light uppercase tracking-[0.22em]"
              >
                <span>Ledger</span>
                {pendingApprovalsCount > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#d6c3a5]" aria-label={`${pendingApprovalsCount} approvals pending`} />
                )}
              </button>
              <span className="hidden items-center gap-1.5 sm:inline-flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    wsConnected ? "bg-emerald-400" : "bg-zinc-500"
                  }`}
                />
                <span>{wsConnected ? "Live" : "Rest"}</span>
              </span>
            </div>
          </div>
        </header>

        {/* Quiet Floating Offline / Sync Banners Only When Active */}
        {(partialError || offlineCount > 0) && (
          <div className="fixed left-1/2 top-[68px] z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-white/15 bg-black/80 px-4 py-1.5 text-[11px] font-light text-zinc-200 backdrop-blur-xl">
            {partialError ? (
              <>
                <span>Offline fallback active</span>
                <button
                  type="button"
                  onClick={() => void loadAllData({ includeHealth: true, forceAnalytics: true })}
                  className="inline-flex items-center gap-1 uppercase tracking-[0.16em] text-[#d6c3a5]"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry
                </button>
              </>
            ) : (
              <>
                <span>{offlineCount} queued</span>
                <button
                  type="button"
                  onClick={() => void loadAllData({ includeHealth: true })}
                  className="uppercase tracking-[0.16em] text-[#d6c3a5]"
                >
                  Sync
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearOfflineQueue();
                    setOfflineCount(0);
                    showToast("Cleared offline queue.", "info");
                  }}
                  className="text-zinc-500 hover:text-white"
                >
                  Clear
                </button>
              </>
            )}
          </div>
        )}

        {/* Full-Screen Centered 3D Studio + Floating Bottom Dock */}
        <main id="main-content" tabIndex={-1} className="h-full w-full focus:outline-none">
          <UnifiedVoiceBar
            stage={stage}
            audioLevelRef={audioLevelRef}
            language={language}
            transcript={transcript}
            parsed={parsed}
            lastVoiceReply={lastVoiceReply}
            speechSupported={speechSupported}
            avatarReaction={avatarReaction}
            personaId={personaId}
            onPersonaChange={setPersonaId}
            onHearCharacter={handleHearCharacter}
            onHearReply={handleHearReply}
            voiceInputRef={voiceInputRef}
            onToggleMic={handleToggleMic}
            onStartHoldMic={startVoiceCapture}
            onStopHoldMic={stopVoiceCapture}
            onSubmitText={submitVoiceText}
            onScanSample={handleScanSample}
            footerSlot={
              <div
                aria-label="Key Metrics"
                className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[10px] uppercase tracking-[0.22em] text-zinc-400"
              >
                <button
                  type="button"
                  onClick={() => openWorkspaceTab("khata")}
                  className="transition hover:text-white"
                >
                  Sales{" "}
                  <span className="ml-1 font-mono text-zinc-200 tabular-nums">
                    {stats ? formatINR(stats.total_sales_today) : "—"}
                  </span>
                </button>
                <span className="text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => openWorkspaceTab("khata")}
                  className="transition hover:text-white"
                >
                  Expense{" "}
                  <span className="ml-1 font-mono text-zinc-300 tabular-nums">
                    {stats ? formatINR(stats.total_expense_today) : "—"}
                  </span>
                </button>
                <span className="text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => openWorkspaceTab("udhari")}
                  className="transition hover:text-[#d6c3a5]"
                >
                  Udhaar{" "}
                  <span className="ml-1 font-mono text-[#d6c3a5] tabular-nums">
                    {stats ? formatINR(stats.total_outstanding) : "—"}
                  </span>
                </button>
                <span className="text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => openWorkspaceTab("forecast")}
                  className="transition hover:text-white"
                >
                  PayScore{" "}
                  <span className="ml-1 font-mono text-zinc-200 tabular-nums">
                    {stats ? `${stats.payscore.score}/100` : "—"}
                  </span>
                </button>
              </div>
            }
          />
        </main>

        {/* Slide-Over Frosted Glass Atelier Drawer (Off-screen until opened) */}
        <AnimatePresence>
          {drawerOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDrawerOpen(false)}
                className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm"
              />
              <motion.aside
                aria-label="Atelier Ledger & Operations Drawer"
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", stiffness: 320, damping: 34 }}
                className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[660px] flex-col border-l border-white/15 bg-[#09090d]/95 shadow-[-24px_0_80px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
              >
                {/* Drawer Header */}
                <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.28em] text-[#d6c3a5]">
                      VoiceKhata Atelier
                    </div>
                    <h2 className="font-editorial text-2xl font-light text-[#f5f2eb]">
                      {TABS.find((t) => t.id === activeTab)?.label || "Ledger"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close Ledger Drawer"
                    className="ghost-pill inline-flex h-8 w-8 items-center justify-center text-zinc-400 hover:text-white"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Drawer Hairline Tabs */}
                <nav
                  aria-label="Drawer Workspace Sections"
                  role="tablist"
                  className="flex items-center gap-6 overflow-x-auto border-b border-white/[0.08] px-6 pt-3"
                >
                  {TABS.map((t, idx) => {
                    const active = activeTab === t.id;
                    const showBadge = t.id === "agents" && pendingApprovalsCount > 0;
                    return (
                      <button
                        key={t.id}
                        id={`tab-${t.id}`}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        aria-controls={`panel-${t.id}`}
                        tabIndex={active ? 0 : -1}
                        onClick={() => setActiveTab(t.id)}
                        onKeyDown={(e) => handleTabKeyDown(e, idx)}
                        className={`inline-flex shrink-0 items-center gap-2 border-b pb-3 text-[11px] uppercase tracking-[0.22em] transition ${
                          active
                            ? "-mb-px border-[#d6c3a5] text-[#f5f2eb]"
                            : "border-transparent text-zinc-500 hover:text-zinc-200"
                        }`}
                      >
                        <span>{t.label}</span>
                        {showBadge && (
                          <span className="rounded-full bg-[#d6c3a5] px-1.5 py-0.5 text-[9px] font-semibold text-black">
                            {pendingApprovalsCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                {/* Scrollable Drawer Content */}
                <div className="flex-1 overflow-y-auto px-6 py-5">
                  <BentoTabs
                    activeTab={activeTab}
                    isLoading={isLoading}
                    syncVersion={syncVersion}
                    stats={stats}
                    entries={entries}
                    customers={customers}
                    gst={gst}
                    forecast={forecast}
                    agentsData={agentsData}
                    lastVoiceReply={lastVoiceReply}
                    stage={stage}
                    briefingLoading={briefingLoading}
                    busyCustomerId={busyCustomerId}
                    busyAgentLogId={busyAgentLogId}
                    busyAgentSlug={busyAgentSlug}
                    onDeleteEntry={handleDeleteEntry}
                    onSettleCustomer={handleSettleCustomer}
                    onRemindCustomer={handleRemindCustomer}
                    onViewInvoice={handleViewInvoice}
                    onMorningBriefing={handleMorningBriefing}
                    onApproveAgent={handleApproveAgent}
                    onRejectAgent={handleRejectAgent}
                    onToggleAgent={handleToggleAgent}
                    onTriggerHeartbeat={handleTriggerHeartbeat}
                    onResetAgentBudget={handleResetAgentBudget}
                  />
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Minimalist Obsidian Toast */}
        {toast && (
          <div
            role={toast.tone === "error" ? "alert" : "status"}
            aria-live={toast.tone === "error" ? "assertive" : "polite"}
            className="fixed bottom-24 right-5 z-50 flex items-center gap-3 rounded-full border border-white/20 bg-[#101014]/95 px-4 py-2 text-xs font-light text-zinc-100 shadow-2xl backdrop-blur-xl sm:bottom-6 sm:right-8"
          >
            <span>{toast.message}</span>
            {toast.onUndo && (
              <button
                type="button"
                onClick={async () => {
                  const fn = toast.onUndo;
                  setToast(null);
                  if (fn) await fn();
                }}
                className="ghost-pill px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em] text-[#d6c3a5]"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Top-Layer Modals */}
        <InvoiceModal invoice={activeInvoice} onClose={() => setActiveInvoice(null)} />
        <BatchPreviewDialog
          items={batchItems}
          title={batchTitle}
          saving={batchSaving}
          onRemoveItem={(idx) =>
            setBatchItems((cur) => (cur ? cur.filter((_, i) => i !== idx) : null))
          }
          onSaveAll={handleSaveBatch}
          onClose={() => setBatchItems(null)}
        />
        <StoreSettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onSaved={async (saved) => {
            showToast(`Saved settings for ${saved.shop_name}`, "success");
            await loadAllData();
          }}
        />
      </div>
    </MotionConfig>
  );
}
