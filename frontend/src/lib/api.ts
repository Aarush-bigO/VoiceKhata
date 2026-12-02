import type {
  AgentsResponse,
  CustomerRecord,
  DashboardStats,
  ForecastData,
  GstInvoice,
  GstReport,
  LedgerEntry,
  MorningBriefing,
  ParsedVoiceEntities,
  StoreSettings,
} from "./types";
import { AVATAR_PERSONAS, getPersonaById } from "./avatar/avatarConfig";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL ||
  API_BASE.replace(/^http/, "ws");

const OFFLINE_QUEUE_KEY = "voicekhata_offline_queue_v1";

export interface OfflineVoiceItem {
  text: string;
  language: string;
  queuedAt: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: isFormData
      ? { ...(init?.headers || {}) }
      : {
          "Content-Type": "application/json",
          ...(init?.headers || {}),
        },
    cache: "no-store",
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new ApiError(res.status, detail || `API ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const fetchHealth = () =>
  apiFetch<{ status: string; service: string; groq_configured: boolean; mode: string }>("/api/health");

export const fetchDashboard = () => apiFetch<DashboardStats>("/api/dashboard");
export const fetchEntries = () => apiFetch<LedgerEntry[]>("/api/entries?limit=50");
export const fetchCustomers = () => apiFetch<CustomerRecord[]>("/api/customers");
export const fetchGstReport = () => apiFetch<GstReport>("/api/gst");
export const fetchForecast = () => apiFetch<ForecastData>("/api/forecast");
export const fetchAgents = () => apiFetch<AgentsResponse>("/api/agents");
export const fetchBriefing = () => apiFetch<MorningBriefing>("/api/briefing");
export const fetchInvoice = (entryId: number) => apiFetch<GstInvoice>(`/api/invoices/${entryId}`);
export const fetchSettings = () => apiFetch<StoreSettings>("/api/settings");

export const updateSettings = (settings: StoreSettings) =>
  apiFetch<{ updated: boolean } & StoreSettings>("/api/settings", {
    method: "PUT",
    body: JSON.stringify(settings),
  });

export const postVoiceText = (text: string, language = "hi-IN", personaId = "Riya") =>
  apiFetch<{
    type: string;
    domain?: string;
    entry?: LedgerEntry;
    actions?: ParsedVoiceEntities[];
    warnings?: { kind: string; message: string; entry_id: number }[];
    response: string;
    parsed: ParsedVoiceEntities;
    stats?: DashboardStats;
  }>("/api/process-voice", {
    method: "POST",
    body: JSON.stringify({ text, language, persona_id: personaId }),
  });

export const postBatchEntries = (items: ParsedVoiceEntities[]) =>
  apiFetch<{ saved: number; entries: LedgerEntry[]; dashboard: DashboardStats }>(
    "/api/entries/batch",
    {
      method: "POST",
      body: JSON.stringify(
        items.map((a) => ({
          type: (a.type as string) || "credit",
          customer_name: a.customer_name || "Walk-in Customer",
          item_description: a.item_description || "Kirana Goods",
          total_amount: Number(a.total_amount || 0),
          paid_amount: Number(a.paid_amount || 0),
          due_amount: Number(a.due_amount || 0),
          payment_mode: a.payment_mode || "cash",
          hsn_code: a.hsn_code || "2106",
          gst_rate: Number(a.gst_rate ?? 5),
          raw_text: a.raw_text || "",
        }))
      ),
    }
  );

export const postScanSample = (sampleMode: "khata" | "bill", file?: File) => {
  const form = new FormData();
  if (file) {
    form.append("image", file);
  } else {
    form.append("sample_mode", sampleMode);
  }
  return apiFetch<{ mode: string; actions: ParsedVoiceEntities[]; vendor?: string }>(
    "/api/process-image",
    {
      method: "POST",
      body: form,
    }
  );
};

export const deleteEntry = (id: number) =>
  apiFetch<{ deleted: boolean }>(`/api/entries/${id}`, { method: "DELETE" });

export const settleCustomer = (id: number) =>
  apiFetch<{ settled: boolean; amount: number; customer: string }>(
    `/api/customers/${id}/settle`,
    { method: "POST" }
  );

export const remindCustomer = (id: number) =>
  apiFetch<{
    reminded: boolean;
    customer: string;
    whatsapp_message: string;
    whatsapp_url: string;
    upi_uri: string;
    tone: string;
  }>(`/api/customers/${id}/remind`, { method: "POST" });

export const approveAgentAction = (logId: number) =>
  apiFetch<{ approved: boolean; id: number; status: string; whatsapp_url?: string | null }>(
    `/api/agents/${logId}/approve`,
    { method: "POST" }
  );

export const rejectAgentAction = (logId: number) =>
  apiFetch<{ rejected: boolean; id: number; status: string }>(
    `/api/agents/${logId}/reject`,
    { method: "POST" }
  );

export const toggleAgentStatus = (slug: string, status?: "active" | "paused") =>
  apiFetch<{ agent: import("./types").AgentRosterItem; log: import("./types").AgentActionLog }>(
    `/api/agents/roster/${slug}/toggle`,
    {
      method: "POST",
      body: status ? JSON.stringify({ status }) : undefined,
    }
  );

export const triggerAgentHeartbeat = (slug: string) =>
  apiFetch<{
    triggered: boolean;
    agent: import("./types").AgentRosterItem;
    log: import("./types").AgentActionLog;
  }>(`/api/agents/roster/${slug}/heartbeat`, { method: "POST" });

export const updateAgentBudget = (
  slug: string,
  monthly_budget_units: number,
  reset_usage = false
) =>
  apiFetch<{ agent: import("./types").AgentRosterItem; log: import("./types").AgentActionLog }>(
    `/api/agents/roster/${slug}/budget`,
    {
      method: "PUT",
      body: JSON.stringify({ monthly_budget_units, reset_usage }),
    }
  );

export const resetDemoData = () =>
  apiFetch<{ reset: boolean; dashboard: DashboardStats }>("/api/demo/reset", {
    method: "POST",
  });

export const fetchEnterpriseStats = () =>
  apiFetch<import("./types").EnterpriseStatsResponse>("/api/enterprise/stats");

export const searchEnterpriseKnowledge = (q: string, limit = 12) =>
  apiFetch<{
    query: string;
    latency_ms: number;
    total_kb_records: number;
    results: import("./types").EnterpriseSearchHit[];
  }>(`/api/enterprise/search?q=${encodeURIComponent(q)}&limit=${limit}`);

export const fetchEnterpriseAnomalies = () =>
  apiFetch<{ count: number; alerts: import("./types").AnomalyAlert[] }>(
    "/api/enterprise/anomalies"
  );

export const fetchBanditRecommendations = () =>
  apiFetch<{ debtors: import("./types").BanditRecommendation[] }>("/api/enterprise/bandit");

export const verifyIfscBranch = (ifsc: string) =>
  apiFetch<import("./types").IfscVerification>(
    `/api/enterprise/ifsc/${encodeURIComponent(ifsc.trim())}`
  );

// ── Offline Queue Helpers (quota-safe localStorage) ──────────────────
export function getOfflineQueue(): OfflineVoiceItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineVoiceItem[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineVoice(text: string, language: string): OfflineVoiceItem[] {
  if (typeof window === "undefined") return [];
  const next = [...getOfflineQueue(), { text, language, queuedAt: new Date().toISOString() }];
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function clearOfflineQueue(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(OFFLINE_QUEUE_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

export async function flushOfflineQueue(): Promise<number> {
  if (typeof window === "undefined") return 0;
  const items = getOfflineQueue();
  if (items.length === 0) return 0;

  let synced = 0;
  const remaining: OfflineVoiceItem[] = [];
  for (const item of items) {
    try {
      await postVoiceText(item.text, item.language);
      synced += 1;
    } catch (err) {
      // Only keep transient failures; drop permanently invalid 4xx items so queue never wedges
      if (!(err instanceof ApiError && err.status >= 400 && err.status < 500)) {
        remaining.push(item);
      }
    }
  }
  try {
    if (remaining.length === 0) {
      window.localStorage.removeItem(OFFLINE_QUEUE_KEY);
    } else {
      window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
  return synced;
}

// ── Cached Voice Synthesis (Zero-Key Hindi TTS) ──────────────────────
let cachedVoices: SpeechSynthesisVoice[] = [];

function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  if (cachedVoices.length === 0) {
    cachedVoices = window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      cachedVoices = window.speechSynthesis.getVoices();
    };
  }
  return cachedVoices;
}

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let speechSeq = 0;
const clientTtsAudioCache = new Map<string, Blob>();
const CLIENT_TTS_CACHE_MAX = 32;
let greetingsPreloaded = false;

function rememberTtsBlob(key: string, blob: Blob) {
  if (clientTtsAudioCache.has(key)) {
    clientTtsAudioCache.delete(key);
  }
  clientTtsAudioCache.set(key, blob);
  while (clientTtsAudioCache.size > CLIENT_TTS_CACHE_MAX) {
    const oldest = clientTtsAudioCache.keys().next().value;
    if (oldest) clientTtsAudioCache.delete(oldest);
    else break;
  }
}

function fadeInAudio(audio: HTMLAudioElement, targetVolume = 0.94, durationMs = 45) {
  audio.volume = 0.05;
  let start: number | null = null;
  const step = (now: number) => {
    if (activeAudioEl !== audio) return;
    if (start === null) start = now;
    const t = Math.max(0, Math.min(1, (now - start) / durationMs));
    audio.volume = Math.max(0, Math.min(1, 0.05 + (targetVolume - 0.05) * t));
    if (t < 1) window.requestAnimationFrame(step);
  };
  window.requestAnimationFrame(step);
}

export function preloadCharacterGreetings() {
  if (typeof window === "undefined" || greetingsPreloaded) return;
  greetingsPreloaded = true;
  void (async () => {
    for (const persona of AVATAR_PERSONAS) {
      const cacheKey = `${persona.id}::${persona.voice.greeting.trim()}`;
      if (clientTtsAudioCache.has(cacheKey)) continue;
      try {
        const resp = await fetch(`${API_BASE}/api/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: persona.voice.greeting,
            persona_id: persona.id,
            language: persona.voice.lang,
          }),
        });
        if (resp.ok) {
          const blob = await resp.blob();
          if (blob.size > 0) rememberTtsBlob(cacheKey, blob);
        }
      } catch {
        // Silent background warmup failure is safe to ignore
      }
    }
  })();
}

export function stopAllSpeech() {
  speechSeq += 1;
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = "";
    } catch {
      // Ignore cleanup error
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // Ignore cleanup error
    }
    activeAudioUrl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel error
    }
  }
}

function speakWithBrowserFallback(
  text: string,
  personaId: string,
  language: string,
  seq: number,
  finish: () => void
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    finish();
    return;
  }
  try {
    const persona = getPersonaById(personaId);
    const utter = new SpeechSynthesisUtterance(text);
    const voices = getAvailableVoices();
    let chosen: SpeechSynthesisVoice | undefined;
    for (const hint of persona.voice.voiceHints) {
      chosen = voices.find((v) => v.name.toLowerCase().includes(hint.toLowerCase()));
      if (chosen) break;
    }
    if (!chosen) {
      chosen =
        voices.find((v) => v.lang.toLowerCase().includes(persona.voice.lang.toLowerCase())) ||
        voices.find((v) => v.lang.toLowerCase().includes("hi-in")) ||
        voices.find((v) => v.lang.toLowerCase().includes("en-in"));
    }
    if (chosen) utter.voice = chosen;
    utter.lang = chosen?.lang || persona.voice.lang || language || "hi-IN";
    utter.pitch = persona.voice.pitch;
    utter.rate = persona.voice.rate;
    const maxWait = Math.min(12000, Math.max(2500, text.length * 90));
    const timerId = window.setTimeout(finish, maxWait);
    utter.onend = () => {
      window.clearTimeout(timerId);
      if (seq === speechSeq) finish();
    };
    utter.onerror = () => {
      window.clearTimeout(timerId);
      finish();
    };
    window.speechSynthesis.speak(utter);
  } catch {
    finish();
  }
}

export function speakAsCharacter(
  text: string,
  personaId = "Riya",
  language = "hi-IN",
  onEnd?: () => void
) {
  if (typeof window === "undefined" || !text.trim()) {
    onEnd?.();
    return;
  }
  stopAllSpeech();
  const seq = speechSeq;
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    onEnd?.();
  };

  const cacheKey = `${personaId}::${text.trim()}`;
  const playBlob = async (blob: Blob) => {
    if (seq !== speechSeq) {
      finish();
      return;
    }
    const url = URL.createObjectURL(blob);
    activeAudioUrl = url;
    const audio = new Audio(url);
    activeAudioEl = audio;
    const safetyId = window.setTimeout(finish, 35000);
    audio.onended = () => {
      window.clearTimeout(safetyId);
      if (seq === speechSeq) stopAllSpeech();
      finish();
    };
    audio.onerror = () => {
      window.clearTimeout(safetyId);
      if (seq === speechSeq) {
        speakWithBrowserFallback(text, personaId, language, seq, finish);
      } else {
        finish();
      }
    };
    fadeInAudio(audio);
    await audio.play();
  };

  const cachedBlob = clientTtsAudioCache.get(cacheKey);
  if (cachedBlob) {
    void playBlob(cachedBlob).catch(() => {
      if (seq !== speechSeq) {
        finish();
        return;
      }
      speakWithBrowserFallback(text, personaId, language, seq, finish);
    });
    return;
  }

  const controller = new AbortController();
  const abortTimer = window.setTimeout(() => controller.abort(), 14000);

  fetch(`${API_BASE}/api/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, persona_id: personaId, language }),
    signal: controller.signal,
  })
    .then(async (resp) => {
      window.clearTimeout(abortTimer);
      if (!resp.ok) throw new Error(`TTS HTTP ${resp.status}`);
      const blob = await resp.blob();
      if (blob.size > 0) rememberTtsBlob(cacheKey, blob);
      await playBlob(blob);
    })
    .catch(() => {
      window.clearTimeout(abortTimer);
      if (seq !== speechSeq) {
        finish();
        return;
      }
      speakWithBrowserFallback(text, personaId, language, seq, finish);
    });
}

export function speakText(text: string, onEnd?: () => void) {
  speakAsCharacter(text, "Riya", "hi-IN", onEnd);
}
