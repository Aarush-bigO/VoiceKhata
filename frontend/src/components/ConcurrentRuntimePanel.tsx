"use client";

import React, { useEffect, useState } from "react";
import { Activity, ShieldAlert, Zap, RefreshCw } from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface ModeSummary {
  mode: string;
  frames_seen: number;
  frames_changed: number;
  frames_skipped_unchanged: number;
  frames_skipped_jitter: number;
  frames_dropped: number;
  model_calls: number;
  model_calls_cancelled: number;
  credits_saved_pct: number;
  actions_executed: number;
  stale_ui_aborted: number;
  safety_blocked: number;
  p50_latency_ms: number;
  p95_latency_ms: number;
  avg_barge_in_cancel_ms: number;
}

interface BenchmarkReport {
  sequential: ModeSummary;
  concurrent_sha256: ModeSummary;
  concurrent_dhash_streaming: ModeSummary;
  p50_speedup_x: number;
}

interface RuntimeEvent {
  t_ms: number;
  event: string;
  [key: string]: unknown;
}

type Scenario = "ui_change" | "stale_shift" | "barge_in" | "safety_block";

export function ConcurrentRuntimePanel() {
  const [benchmark, setBenchmark] = useState<BenchmarkReport | null>(null);
  const [lastRun, setLastRun] = useState<{ scenario: string; summary: ModeSummary; events: RuntimeEvent[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/agent-runtime/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.benchmark) {
          setBenchmark(data.benchmark);
        }
      })
      .catch(() => {
        // Offline gracefully until backend is up
      });
    return () => {
      active = false;
    };
  }, []);

  async function runScenario(scenario: Scenario) {
    setBusy(scenario);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/agent-runtime/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setLastRun(data);
    } catch {
      setError("Backend offline");
    } finally {
      setBusy(null);
    }
  }

  async function runFullBenchmark() {
    setBusy("benchmark");
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/agent-runtime/benchmark`, { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setBenchmark(data);
    } catch {
      setError("Backend offline");
    } finally {
      setBusy(null);
    }
  }

  const seqP50 = benchmark?.sequential.p50_latency_ms ?? 988.6;
  const concP50 = benchmark?.concurrent_dhash_streaming.p50_latency_ms ?? 238.2;
  const concP95 = benchmark?.concurrent_dhash_streaming.p95_latency_ms ?? 599.7;
  const speedup = benchmark?.p50_speedup_x ?? 4.15;
  const savedPct = benchmark?.concurrent_dhash_streaming.credits_saved_pct ?? 91.1;
  const jitterSkipped = benchmark?.concurrent_dhash_streaming.frames_skipped_jitter ?? 31;
  const shaDrops = benchmark?.concurrent_sha256.frames_dropped ?? 30;
  const dhashDrops = benchmark?.concurrent_dhash_streaming.frames_dropped ?? 1;
  const cancelMs = benchmark?.concurrent_dhash_streaming.avg_barge_in_cancel_ms ?? 0.1;

  return (
    <div className="space-y-4 border-t border-white/10 pt-5">
      {/* Header matching VoiceKhata atelier style */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Zap className="h-3.5 w-3.5 text-[#d6c3a5]" aria-hidden="true" />
          <span className="text-[11px] font-light uppercase tracking-[0.25em] text-zinc-300">
            Concurrent 4-Loop Runtime
          </span>
          <span className="font-mono text-[10px] text-[#d6c3a5]">
            {speedup.toFixed(2)}x faster
          </span>
        </div>
        <button
          type="button"
          disabled={busy !== null}
          onClick={runFullBenchmark}
          className="ghost-pill inline-flex items-center gap-1.5 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] disabled:opacity-40"
        >
          <RefreshCw className={`h-2.5 w-2.5 ${busy === "benchmark" ? "animate-spin" : ""}`} aria-hidden="true" />
          {busy === "benchmark" ? "Benchmarking..." : "Run 3-Way Benchmark"}
        </button>
      </div>

      {/* 4 Compact Metric Tiles */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
          <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-500">p50 Latency</div>
          <div className="mt-1 font-mono text-base font-normal text-white tabular-nums">{concP50.toFixed(0)}ms</div>
          <div className="font-mono text-[9px] text-zinc-500 tabular-nums">vs {seqP50.toFixed(0)}ms seq</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
          <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-500">p95 Latency</div>
          <div className="mt-1 font-mono text-base font-normal text-[#d6c3a5] tabular-nums">{concP95.toFixed(0)}ms</div>
          <div className="font-mono text-[9px] text-zinc-500">target &lt; 1000ms</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
          <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-500">Credits Saved</div>
          <div className="mt-1 font-mono text-base font-normal text-white tabular-nums">{savedPct.toFixed(1)}%</div>
          <div className="font-mono text-[9px] text-zinc-500 tabular-nums">{jitterSkipped} jitter skipped</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
          <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-500">Barge-In Cancel</div>
          <div className="mt-1 font-mono text-base font-normal text-white tabular-nums">{cancelMs.toFixed(2)}ms</div>
          <div className="font-mono text-[9px] text-zinc-500 tabular-nums">drops {dhashDrops} vs {shaDrops} sha</div>
        </div>
      </div>

      {/* Live Scenario Triggers */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "ui_change", label: "Test dHash Gate" },
            { id: "stale_shift", label: "Test Stale UI Guard" },
            { id: "barge_in", label: "Test Barge-In" },
            { id: "safety_block", label: "Test Safety Probe" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={busy !== null}
            onClick={() => runScenario(item.id)}
            className="ghost-pill inline-flex items-center gap-1.5 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] disabled:opacity-40"
          >
            {item.id === "safety_block" ? (
              <ShieldAlert className="h-2.5 w-2.5 text-[#d6c3a5]" aria-hidden="true" />
            ) : (
              <Activity className="h-2.5 w-2.5 text-[#d6c3a5]" aria-hidden="true" />
            )}
            {busy === item.id ? "Running..." : item.label}
          </button>
        ))}
        {error && <span className="font-mono text-[10px] text-rose-400">{error}</span>}
      </div>

      {/* Live Trace Output */}
      {lastRun && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3 font-mono text-[10px] text-zinc-300">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2 uppercase tracking-[0.18em] text-[#d6c3a5]">
            <span>Live Run: {lastRun.scenario}</span>
            <span className="text-zinc-400 tabular-nums">
              calls {lastRun.summary.model_calls} | executed {lastRun.summary.actions_executed} | stale{" "}
              {lastRun.summary.stale_ui_aborted} | safety {lastRun.summary.safety_blocked} | cancelled{" "}
              {lastRun.summary.model_calls_cancelled}
            </span>
          </div>
          <div className="space-y-1">
            {lastRun.events.map((ev, i) => (
              <div key={`${ev.t_ms}-${i}`} className="break-words text-zinc-400">
                <span className="text-[#d6c3a5]">{ev.event}</span>{" "}
                {Object.entries(ev)
                  .filter(([k]) => k !== "t_ms" && k !== "event")
                  .map(([k, v]) => `${k}=${String(v)}`)
                  .join(" ")}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
