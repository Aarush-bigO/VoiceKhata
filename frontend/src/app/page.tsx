"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import {
  Activity,
  BookOpen,
  FileText,
  IndianRupee,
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
import { AgentControlPlane } from "@/components/AgentControlPlane";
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
  { id: "khata", label: "Studio & Khata", icon: BookOpen },
  { id: "udhari", label: "Smart Udhaar", icon: Users },
  { id: "gst", label: "GST Autopilot", icon: FileText },
  { id: "forecast", label: "Forecast & PayScore", icon: TrendingUp },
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

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#090a10] pb-20 text-zinc-100 md:pb-10">
        <a
          href="#main-content"
          className="visually-hidden fixed left-4 top-2 z-50 rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white"
        >
          Skip to main content
        </a>

        {/* Top Operator Bar */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090a10]/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-600 to-amber-600 font-bold text-white"
              >
                ₹
              </span>
              <div>
                <div className="text-sm font-bold text-white">VoiceKhata AI CFO</div>
                <div className="font-mono text-xs text-zinc-400">{backendMode}</div>
              </div>
            </div>

            {/* Accessible Desktop Tabs */}
            <nav
              aria-label="Primary Workspace"
              role="tablist"
              className="hidden items-center gap-1 rounded-xl border border-white/10 bg-black/45 p-1 md:flex"
            >
              {TABS.map((t, idx) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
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
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-orange-600 text-white"
                        : "text-zinc-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {/* Controls */}
            <div className="flex items-center gap-2 font-mono text-xs">
              <button
                type="button"
                aria-pressed={ttsMuted}
                aria-label={ttsMuted ? "Unmute Hindi Voice Replies" : "Mute Hindi Voice Replies"}
                onClick={() => setTtsMuted((m) => !m)}
                className="min-h-[32px] rounded-lg border border-white/15 bg-white/5 p-1.5 text-zinc-200 hover:border-orange-400/50"
              >
                {ttsMuted ? (
                  <VolumeX className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                aria-label={`Switch speech language (current ${language})`}
                onClick={() => setLanguage((l) => (l === "hi-IN" ? "en-IN" : "hi-IN"))}
                className="min-h-[32px] rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-zinc-200 hover:border-orange-400/50"
              >
                {language}
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Shop & UPI Settings"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-zinc-200 hover:border-orange-400/50 hover:bg-white/10"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Settings</span>
              </button>
              <button
                type="button"
                onClick={handleResetDemo}
                aria-label="Reset demo kirana data"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-zinc-200 hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Reset Demo</span>
              </button>
              <span
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2 py-1 ${
                  wsConnected
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
                    : "border-zinc-700 bg-zinc-900 text-zinc-300"
                }`}
              >
                {wsConnected ? (
                  <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {wsConnected ? "LIVE" : "REST"}
              </span>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl space-y-5 px-4 pt-5 focus:outline-none">
          {partialError && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2 text-xs text-red-200"
            >
              <span>Some backend endpoints could not be reached. Local/offline fallback active.</span>
              <button
                type="button"
                onClick={() => void loadAllData({ includeHealth: true, forceAnalytics: true })}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry
              </button>
            </div>
          )}

          {offlineCount > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs text-amber-200"
            >
              <span>{offlineCount} voice entries queued locally offline.</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadAllData({ includeHealth: true })}
                  className="inline-flex items-center gap-1 font-semibold underline"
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
                  className="font-semibold text-amber-100/90 underline hover:text-white"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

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

          {/* KPI Stats Strip */}
          <section aria-label="Today's Key Metrics" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-[#121420] p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Today&apos;s Sales</span>
                <IndianRupee className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {stats ? formatINR(stats.total_sales_today) : "—"}
              </div>
              <div className="mt-1 font-mono text-xs text-zinc-400">
                UPI {formatINR(stats?.upi_today || 0)} • Cash {formatINR(stats?.cash_today || 0)}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121420] p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Today&apos;s Expense</span>
                <Activity className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-red-300">
                {stats ? formatINR(stats.total_expense_today) : "—"}
              </div>
              <div className="mt-1 font-mono text-xs text-zinc-400">
                Net Profit: {formatINR(stats?.net_profit_today || 0)}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121420] p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Pending Udhaar</span>
                <Users className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-orange-300">
                {stats ? formatINR(stats.total_outstanding) : "—"}
              </div>
              <div className="mt-1 font-mono text-xs text-zinc-400">
                {stats?.top_debtors?.length || 0} active credit accounts
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121420] p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>PayScore &amp; Entries</span>
                <TrendingUp className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-cyan-300">
                {stats ? stats.payscore.score : "—"}
                <span className="text-sm text-zinc-400">/100</span>
              </div>
              <div className="mt-1 font-mono text-xs text-zinc-400">
                {stats?.entries_today ?? 0} today • {stats?.total_customers ?? 0} customers
              </div>
            </div>
          </section>

          <BentoTabs
            activeTab={activeTab}
            isLoading={isLoading}
            stats={stats}
            entries={entries}
            customers={customers}
            gst={gst}
            forecast={forecast}
            lastVoiceReply={lastVoiceReply}
            stage={stage}
            briefingLoading={briefingLoading}
            busyCustomerId={busyCustomerId}
            onDeleteEntry={handleDeleteEntry}
            onSettleCustomer={handleSettleCustomer}
            onRemindCustomer={handleRemindCustomer}
            onViewInvoice={handleViewInvoice}
            onMorningBriefing={handleMorningBriefing}
          />

          <AgentControlPlane
            agentsData={agentsData}
            pendingLogId={busyAgentLogId}
            busyAgentSlug={busyAgentSlug}
            onApprove={handleApproveAgent}
            onReject={handleRejectAgent}
            onToggleAgent={handleToggleAgent}
            onTriggerHeartbeat={handleTriggerHeartbeat}
            onResetAgentBudget={handleResetAgentBudget}
          />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile Workspace"
          role="tablist"
          className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-white/10 bg-[#090a10]/95 py-2 backdrop-blur-md md:hidden"
        >
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`flex min-h-[36px] flex-col items-center gap-0.5 px-2 py-1 text-xs ${
                  active ? "font-semibold text-orange-300" : "text-zinc-300"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{t.label.split(" ")[0]}</span>
              </button>
            );
          })}
        </nav>

        {/* Accessible Toast Live Region with 6s Undo */}
        {toast && (
          <div
            role={toast.tone === "error" ? "alert" : "status"}
            aria-live={toast.tone === "error" ? "assertive" : "polite"}
            className={`fixed bottom-16 right-4 z-40 flex items-center gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium text-white shadow-xl md:bottom-5 ${
              toast.tone === "error"
                ? "border-red-500/50 bg-[#2a1216]"
                : toast.tone === "success"
                ? "border-emerald-500/50 bg-[#11241c]"
                : "border-orange-500/45 bg-[#171926]"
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
                className="rounded-md bg-white/15 px-2 py-1 font-bold text-white hover:bg-white/25"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-zinc-300 hover:text-white"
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
