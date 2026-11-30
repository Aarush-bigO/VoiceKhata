"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import {
  BookOpen,
  Bot,
  FileText,
  RefreshCw,
  RotateCcw,
  Settings,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { UnifiedVoiceBar } from "@/components/UnifiedVoiceBar";
import type { AvatarReactionCue } from "@/components/Avatar3DStage";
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
  rejectAgentAction,
  remindCustomer,
  resetDemoData,
  settleCustomer,
  speakText,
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
  { id: "khata", label: "Roznamcha Khata", icon: BookOpen },
  { id: "udhari", label: "Smart Udhaar", icon: Users },
  { id: "gst", label: "GST & Bills", icon: FileText },
  { id: "forecast", label: "Forecast", icon: TrendingUp },
  { id: "agents", label: "AI Team", icon: Bot },
];

export default function VoiceKhataPage() {
  const [activeTab, setActiveTab] = useState<AppTab>("khata");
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
  const [avatarReaction, setAvatarReaction] = useState<AvatarReactionCue | null>(null);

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

  const maybeSpeak = useCallback((text: string, onDone?: () => void) => {
    if (ttsMutedRef.current) {
      onDone?.();
      return;
    }
    speakText(text, onDone);
  }, []);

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
    return () => {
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
        wsRef.current.send(JSON.stringify({ type: "voice_input", text, language }));
        return;
      }

      try {
        const res = await postVoiceText(text, language);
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
      setTranscript((finalTranscriptRef.current + " " + interim).trim());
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
      const finalText = finalTranscriptRef.current.trim();
      if (finalText) {
        finalTranscriptRef.current = "";
        submitVoiceText(finalText);
      } else {
        setStage((s) => (s === "listening" ? "idle" : s));
      }
    };
    recognitionRef.current = recognition;
    recognition.start();
  }, [language, showToast, startMicMeter, stopMicMeter, submitVoiceText]);

  const stopVoiceCapture = useCallback(() => {
    recognitionRef.current?.stop();
    stopMicMeter();
    const pending = finalTranscriptRef.current.trim();
    if (pending) {
      finalTranscriptRef.current = "";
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
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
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
      setBusyAgentSlug(slug);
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
      <div className="min-h-screen pb-20 text-zinc-900 md:pb-8">
        <a
          href="#main-content"
          className="visually-hidden fixed left-4 top-2 z-50 rounded-lg border-2 border-zinc-900 bg-[#c83718] px-3 py-2 text-xs font-bold text-white"
        >
          Skip to main content
        </a>

        {/* Tactile Editorial Header Bar */}
        <header className="sticky top-0 z-30 border-b-2 border-zinc-900 bg-[#FFFDF8]/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 items-center justify-center rounded-lg border-[1.5px] border-zinc-900 bg-[#c83718] font-extrabold text-white shadow-[2px_2px_0_#18181B]"
              >
                ₹
              </span>
              <div>
                <div className="text-sm font-extrabold tracking-tight text-zinc-950">
                  VoiceKhata <span className="font-mono text-[11px] font-bold text-[#c83718]">· AI MUNIM</span>
                </div>
                <div className="font-mono text-[11px] font-medium text-zinc-600">{backendMode}</div>
              </div>
            </div>

            {/* Accessible Desktop Workspace Tabs */}
            <nav
              aria-label="Primary Workspace"
              role="tablist"
              className="hidden items-center gap-1 rounded-xl border-[1.5px] border-zinc-900 bg-[#EFE8DA] p-1 lg:flex"
            >
              {TABS.map((t, idx) => {
                const Icon = t.icon;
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
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-zinc-900 text-white shadow-[1px_1px_0_#c83718]"
                        : "text-zinc-800 hover:bg-white/70"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.label}</span>
                    {showBadge && (
                      <span className="rounded-full bg-amber-300 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-zinc-950">
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Controls */}
            <div className="flex items-center gap-1.5 font-mono text-xs">
              <button
                type="button"
                aria-pressed={ttsMuted}
                aria-label={ttsMuted ? "Unmute Hindi Voice Replies" : "Mute Hindi Voice Replies"}
                onClick={() => setTtsMuted((m) => !m)}
                className="min-h-[32px] rounded-lg border-[1.5px] border-zinc-900 bg-white p-1.5 text-zinc-900 hover:bg-[#EFE8DA]"
              >
                {ttsMuted ? (
                  <VolumeX className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[#c83718]" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                aria-label={`Switch speech language (current ${language})`}
                onClick={() => setLanguage((l) => (l === "hi-IN" ? "en-IN" : "hi-IN"))}
                className="min-h-[32px] rounded-lg border-[1.5px] border-zinc-900 bg-white px-2.5 py-1 font-bold text-zinc-900 hover:bg-[#EFE8DA]"
              >
                {language}
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Shop & UPI Settings"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border-[1.5px] border-zinc-900 bg-white px-2.5 py-1 font-bold text-zinc-900 hover:bg-[#EFE8DA]"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Settings</span>
              </button>
              <button
                type="button"
                onClick={handleResetDemo}
                aria-label="Reset demo kirana data"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border-[1.5px] border-zinc-900 bg-white px-2.5 py-1 font-bold text-zinc-900 hover:bg-[#EFE8DA]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Reset</span>
              </button>
              <span
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border-[1.5px] border-zinc-900 px-2 py-1 font-bold ${
                  wsConnected
                    ? "bg-emerald-100 text-emerald-950"
                    : "bg-zinc-200 text-zinc-900"
                }`}
              >
                {wsConnected ? (
                  <Wifi className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 text-zinc-700" aria-hidden="true" />
                )}
                {wsConnected ? "LIVE" : "REST"}
              </span>
            </div>
          </div>
        </header>

        {/* Main Split-Screen Bahi-Khata Workbench */}
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-[1440px] space-y-4 px-4 pt-4 focus:outline-none"
        >
          {partialError && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between rounded-xl border-[1.5px] border-red-900 bg-red-100 px-4 py-2 text-xs font-semibold text-red-950"
            >
              <span>Some backend endpoints could not be reached. Local/offline fallback active.</span>
              <button
                type="button"
                onClick={() => void loadAllData({ includeHealth: true, forceAnalytics: true })}
                className="inline-flex items-center gap-1 font-bold underline"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry
              </button>
            </div>
          )}

          {offlineCount > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-xl border-[1.5px] border-amber-900 bg-amber-100 px-4 py-2 text-xs font-semibold text-amber-950"
            >
              <span>{offlineCount} voice entries queued locally offline.</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadAllData({ includeHealth: true })}
                  className="inline-flex items-center gap-1 font-bold underline"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" /> Sync Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearOfflineQueue();
                    setOfflineCount(0);
                    showToast("Cleared offline voice queue.", "info");
                  }}
                  className="font-bold underline hover:text-zinc-950"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Compact Ruled 4-Cell Bahi-Khata Summary Strip */}
          <section
            aria-label="Today's Key Metrics"
            className="khata-card grid grid-cols-2 divide-y-[1.5px] divide-zinc-900 overflow-hidden rounded-xl md:grid-cols-4 md:divide-x-[1.5px] md:divide-y-0"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                  Today Sales
                </div>
                <div className="font-mono text-lg font-extrabold text-emerald-800 tabular-nums">
                  {stats ? formatINR(stats.total_sales_today) : "—"}
                </div>
              </div>
              <div className="text-right font-mono text-[10px] text-zinc-600 tabular-nums">
                <div>UPI {formatINR(stats?.upi_today || 0)}</div>
                <div>Cash {formatINR(stats?.cash_today || 0)}</div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                  Expense / P&amp;L
                </div>
                <div className="font-mono text-lg font-extrabold text-red-800 tabular-nums">
                  {stats ? formatINR(stats.total_expense_today) : "—"}
                </div>
              </div>
              <div className="text-right font-mono text-[10px] font-semibold text-zinc-700 tabular-nums">
                Net {formatINR(stats?.net_profit_today || 0)}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                  Pending Udhaar
                </div>
                <div className="font-mono text-lg font-extrabold text-[#c83718] tabular-nums">
                  {stats ? formatINR(stats.total_outstanding) : "—"}
                </div>
              </div>
              <div className="text-right font-mono text-[10px] text-zinc-600">
                {stats?.top_debtors?.length || 0} active dues
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                  PayScore
                </div>
                <div className="font-mono text-lg font-extrabold text-zinc-950 tabular-nums">
                  {stats ? `${stats.payscore.score}/100` : "—"}
                </div>
              </div>
              <div className="text-right font-mono text-[10px] text-zinc-600">
                {stats?.entries_today ?? 0} today · {stats?.total_customers ?? 0} cust
              </div>
            </div>
          </section>

          {/* Desktop Asymmetric Split Cockpit */}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            {/* Left Workbench: Sticky 3D Muneem Avatar Studio + Mic + Command Input */}
            <div className="lg:sticky lg:top-[72px] lg:col-span-5">
              <UnifiedVoiceBar
                stage={stage}
                audioLevelRef={audioLevelRef}
                language={language}
                transcript={transcript}
                parsed={parsed}
                speechSupported={speechSupported}
                avatarReaction={avatarReaction}
                voiceInputRef={voiceInputRef}
                onToggleMic={handleToggleMic}
                onStartHoldMic={startVoiceCapture}
                onStopHoldMic={stopVoiceCapture}
                onSubmitText={submitVoiceText}
                onScanSample={handleScanSample}
              />
            </div>

            {/* Right Workbench: Live Ledger Register, Udhaar, GST, Forecast & Paperclip AI Team */}
            <div className="lg:col-span-7">
              <BentoTabs
                activeTab={activeTab}
                isLoading={isLoading}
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
          </div>
        </main>

        {/* Mobile / Tablet Bottom Navigation */}
        <nav
          aria-label="Mobile Workspace"
          role="tablist"
          className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t-2 border-zinc-900 bg-[#FFFDF8]/95 py-1.5 backdrop-blur-sm lg:hidden"
        >
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            const showBadge = t.id === "agents" && pendingApprovalsCount > 0;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`relative flex min-h-[38px] flex-col items-center gap-0.5 px-2 py-1 text-[11px] ${
                  active ? "font-extrabold text-[#c83718]" : "font-semibold text-zinc-700"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{t.label.split(" ")[0]}</span>
                {showBadge && (
                  <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-[#c83718]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Accessible Toast Live Region with 6s Undo */}
        {toast && (
          <div
            role={toast.tone === "error" ? "alert" : "status"}
            aria-live={toast.tone === "error" ? "assertive" : "polite"}
            className={`fixed bottom-16 right-4 z-40 flex items-center gap-3 rounded-xl border-2 border-zinc-900 px-4 py-2.5 text-xs font-bold shadow-[4px_4px_0_#18181B] lg:bottom-5 ${
              toast.tone === "error"
                ? "bg-red-100 text-red-950"
                : toast.tone === "success"
                ? "bg-emerald-100 text-emerald-950"
                : "bg-[#FFFDF8] text-zinc-950"
            }`}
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
                className="rounded-md border border-zinc-900 bg-white px-2 py-0.5 font-extrabold text-zinc-950 hover:bg-zinc-100"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-zinc-700 hover:text-zinc-950"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Native Top-Layer GST Invoice, Batch Preview & Store Settings Modals */}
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
