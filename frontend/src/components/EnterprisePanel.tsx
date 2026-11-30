"use client";

import React, { useEffect, useId, useState } from "react";
import { AlertTriangle, Cpu, Search, ShieldCheck, Sparkles } from "lucide-react";
import {
  fetchBanditRecommendations,
  fetchEnterpriseAnomalies,
  fetchEnterpriseStats,
  formatINR,
  searchEnterpriseKnowledge,
  verifyIfscBranch,
} from "@/lib/api";
import type {
  AnomalyAlert,
  BanditRecommendation,
  EnterpriseSearchHit,
  EnterpriseStatsResponse,
  IfscVerification,
} from "@/lib/types";

interface EnterprisePanelProps {
  syncVersion?: number;
}

export function EnterprisePanel({ syncVersion = 0 }: EnterprisePanelProps) {
  const kbSearchId = useId();
  const ifscInputId = useId();

  const [stats, setStats] = useState<EnterpriseStatsResponse | null>(null);
  const [anomalies, setAnomalies] = useState<AnomalyAlert[]>([]);
  const [bandits, setBandits] = useState<BanditRecommendation[]>([]);

  const [query, setQuery] = useState("");
  const [searchLatency, setSearchLatency] = useState<number | null>(null);
  const [searchHits, setSearchHits] = useState<EnterpriseSearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  const [ifscCode, setIfscCode] = useState("SBIN0000691");
  const [ifscResult, setIfscResult] = useState<IfscVerification | null>(null);
  const [checkingIfsc, setCheckingIfsc] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetchEnterpriseStats(),
      fetchEnterpriseAnomalies(),
      fetchBanditRecommendations(),
    ]).then(([sRes, aRes, bRes]) => {
      if (!active) return;
      if (sRes.status === "fulfilled") setStats(sRes.value);
      if (aRes.status === "fulfilled") setAnomalies(aRes.value.alerts);
      if (bRes.status === "fulfilled") setBandits(bRes.value.debtors);
    });
    return () => {
      active = false;
    };
  }, [syncVersion]);

  const handleKbSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) {
      setSearchHits([]);
      setSearchLatency(null);
      return;
    }
    setSearching(true);
    try {
      const res = await searchEnterpriseKnowledge(cleaned, 10);
      setSearchHits(res.results);
      setSearchLatency(res.latency_ms);
    } finally {
      setSearching(false);
    }
  };

  const handleIfscVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ifscCode.trim()) return;
    setCheckingIfsc(true);
    try {
      const res = await verifyIfscBranch(ifscCode);
      setIfscResult(res);
    } finally {
      setCheckingIfsc(false);
    }
  };

  const totalRecords = stats?.kb_stats?.total_records ?? 30433;
  const usdInr = stats?.fx?.inr ?? 84.45;
  const sgdInr = stats?.fx?.sgd_inr ?? 62.95;

  return (
    <section aria-label="Enterprise Knowledge & ML Engine" className="space-y-5">
      {/* Compact Hairline Engine Telemetry */}
      <div className="grid grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/10 bg-white/[0.02]">
        <div className="px-4 py-3">
          <div className="text-[10px] uppercase tracking-[0.22em] text-zinc-500">Indic KB</div>
          <div className="mt-1 font-mono text-lg font-light text-[#f5f2eb] tabular-nums">
            {totalRecords.toLocaleString("en-IN")}
          </div>
          <div className="text-[10px] text-zinc-500">&lt;1.5ms index</div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[10px] uppercase tracking-[0.22em] text-zinc-500">Live FX</div>
          <div className="mt-1 font-mono text-lg font-light text-[#d6c3a5] tabular-nums">
            ₹{usdInr}
          </div>
          <div className="text-[10px] text-zinc-500">USD · SGD ₹{sgdInr}</div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[10px] uppercase tracking-[0.22em] text-zinc-500">MCP / Audit</div>
          <div className="mt-1 font-mono text-lg font-light text-white tabular-nums">
            {anomalies.length} alerts
          </div>
          <div className="text-[10px] text-zinc-500">/api/mcp · 7 tools</div>
        </div>
      </div>

      {/* 30,433-Record Knowledge & HSN Search */}
      <div className="space-y-2.5">
        <form
          onSubmit={handleKbSearch}
          className="flex items-center gap-2 border-b border-white/15 pb-2 focus-within:border-[#d6c3a5]"
        >
          <Search className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
          <label htmlFor={kbSearchId} className="sr-only">
            Search 30K Indic Enterprise Database
          </label>
          <input
            id={kbSearchId}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search SKUs, Mandi rates, UPI errors (U30), HSN, or cyber scams..."
            className="w-full bg-transparent text-xs font-light tracking-wide text-white placeholder-zinc-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searching}
            className="ghost-pill px-3 py-1 text-[10px] uppercase tracking-[0.18em]"
          >
            {searching ? "..." : "Query"}
          </button>
        </form>

        {searchHits.length > 0 && (
          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/10 bg-white/[0.02]">
            {searchLatency !== null && (
              <div className="flex items-center justify-between px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-[#d6c3a5]">
                <span>{searchHits.length} Results</span>
                <span className="font-mono tabular-nums">{searchLatency} ms</span>
              </div>
            )}
            {searchHits.map((hit) => (
              <div key={hit.id} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-light text-white">{hit.title}</span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#d6c3a5]">
                    {hit.type}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] font-light text-zinc-400">{hit.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Z-Score Statistical Anomaly Guard */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <span className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-zinc-400">
            <AlertTriangle className="h-3.5 w-3.5 text-[#d6c3a5]" aria-hidden="true" />
            Z-Score Watchdog
          </span>
          <span className="font-mono text-[10px] text-zinc-500">{anomalies.length} flagged</span>
        </div>
        <div className="divide-y divide-white/[0.06]">
          {anomalies.length === 0 ? (
            <div className="p-4 text-[11px] font-light text-zinc-500">
              No statistical spikes or odd-hour anomalies detected.
            </div>
          ) : (
            anomalies.slice(0, 4).map((a, idx) => (
              <div key={`${a.kind}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-xs font-light text-white">
                    {a.customer} <span className="text-[10px] uppercase tracking-[0.16em] text-[#d6c3a5]">· {a.kind}</span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-zinc-400">{a.detail}</div>
                </div>
                <span className="shrink-0 font-mono text-xs text-zinc-200 tabular-nums">
                  {formatINR(a.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Thompson Sampling Bandit Matrix */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <span className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-zinc-400">
            <Sparkles className="h-3.5 w-3.5 text-[#d6c3a5]" aria-hidden="true" />
            Thompson Bandit Optimizer
          </span>
          <span className="font-mono text-[10px] text-zinc-500">60 Beta arms</span>
        </div>
        <div className="divide-y divide-white/[0.06]">
          {bandits.length === 0 ? (
            <div className="p-4 text-[11px] font-light text-zinc-500">
              Zero overdue accounts — bandit awaiting next credit cycle.
            </div>
          ) : (
            bandits.map((b) => (
              <div key={b.customer_id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-xs font-light text-white">
                    {b.customer_name} · <span className="text-[#d6c3a5]">{formatINR(b.due)}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                    {b.channel} · {b.tone} · {b.timing}
                  </div>
                </div>
                <span className="font-mono text-xs text-[#d6c3a5] tabular-nums">
                  p={b.confidence.toFixed(2)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Live Razorpay Open IFSC Verifier */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5 text-[#d6c3a5]" aria-hidden="true" />
            Open Bank IFSC Verify
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500">
            <Cpu className="h-3 w-3" aria-hidden="true" /> Live Web API
          </span>
        </div>
        <form onSubmit={handleIfscVerify} className="flex items-center gap-2">
          <label htmlFor={ifscInputId} className="sr-only">
            IFSC Code
          </label>
          <input
            id={ifscInputId}
            type="text"
            value={ifscCode}
            onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
            maxLength={11}
            placeholder="e.g. SBIN0000691"
            className="flex-1 rounded-full border border-white/15 bg-black/40 px-3.5 py-1.5 font-mono text-xs uppercase text-white focus:border-[#d6c3a5] focus:outline-none"
          />
          <button
            type="submit"
            disabled={checkingIfsc}
            className="ghost-pill px-4 py-1.5 text-[10px] uppercase tracking-[0.2em]"
          >
            {checkingIfsc ? "..." : "Verify"}
          </button>
        </form>
        {ifscResult && (
          <div className="mt-2.5 text-[11px] font-light text-zinc-300">
            {ifscResult.valid ? (
              <span>
                <span className="text-[#d6c3a5]">{ifscResult.bank}</span> · {ifscResult.branch}
                {ifscResult.city ? `, ${ifscResult.city}` : ""} ({ifscResult.source})
              </span>
            ) : (
              <span className="text-red-300">{ifscResult.error}</span>
            )}
          </div>
        )}
      </div>

      {/* APMC Mandi Benchmark Rates & Kirana FEFO Stock Pulse */}
      {stats && (stats.mandi_rates?.length > 0 || stats.sku_alerts?.length > 0) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <div className="mb-2 text-[10px] uppercase tracking-[0.22em] text-[#d6c3a5]">
              APMC Mandi Benchmarks
            </div>
            <div className="space-y-2">
              {stats.mandi_rates.slice(0, 3).map((m) => (
                <div key={m.mandi_id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-light text-zinc-200">{m.commodity}</span>
                  <span className="shrink-0 font-mono text-zinc-400 tabular-nums">
                    ₹{m.modal_price}/{m.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <div className="mb-2 text-[10px] uppercase tracking-[0.22em] text-[#d6c3a5]">
              Kirana FEFO SKUs
            </div>
            <div className="space-y-2">
              {stats.sku_alerts.slice(0, 3).map((s) => (
                <div key={s.sku_id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-light text-zinc-200">{s.name}</span>
                  <span className="shrink-0 font-mono text-zinc-400 tabular-nums">
                    Qty {s.stock}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
