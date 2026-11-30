"use client";

import React, { useId, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  Download,
  ExternalLink,
  Printer,
  Search,
  Trash2,
  Volume2,
} from "lucide-react";
import type {
  AgentsResponse,
  CustomerRecord,
  DashboardStats,
  ForecastData,
  GstReport,
  LedgerEntry,
  VoiceStage,
} from "@/lib/types";
import { formatINR } from "@/lib/api";
import { AgentControlPlane } from "./AgentControlPlane";
import { EnterprisePanel } from "./EnterprisePanel";

export type AppTab = "khata" | "udhari" | "gst" | "forecast" | "agents" | "engine";

function csvCell(value: unknown): string {
  let str = String(value ?? "");
  if (/^[\s\t\r]*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

interface BentoTabsProps {
  activeTab: AppTab;
  isLoading?: boolean;
  syncVersion?: number;
  stats: DashboardStats | null;
  entries: LedgerEntry[];
  customers: CustomerRecord[];
  gst: GstReport | null;
  forecast: ForecastData | null;
  agentsData: AgentsResponse | null;
  lastVoiceReply: string;
  stage: VoiceStage;
  briefingLoading?: boolean;
  busyCustomerId?: number | null;
  busyAgentLogId?: number | null;
  busyAgentSlug?: string | null;
  onDeleteEntry: (id: number) => void;
  onSettleCustomer: (id: number) => void;
  onRemindCustomer: (id: number) => void;
  onViewInvoice: (entryId: number) => void;
  onMorningBriefing: () => void;
  onApproveAgent: (logId: number) => void;
  onRejectAgent: (logId: number) => void;
  onToggleAgent: (slug: string, nextStatus: "active" | "paused") => void;
  onTriggerHeartbeat: (slug: string) => void;
  onResetAgentBudget: (slug: string, currentCap: number) => void;
}

export function BentoTabs({
  activeTab,
  isLoading = false,
  syncVersion = 0,
  stats,
  entries,
  customers,
  gst,
  forecast,
  agentsData,
  briefingLoading = false,
  busyCustomerId = null,
  busyAgentLogId = null,
  busyAgentSlug = null,
  onDeleteEntry,
  onSettleCustomer,
  onRemindCustomer,
  onViewInvoice,
  onMorningBriefing,
  onApproveAgent,
  onRejectAgent,
  onToggleAgent,
  onTriggerHeartbeat,
  onResetAgentBudget,
}: BentoTabsProps) {
  const [entrySearch, setEntrySearch] = useState("");
  const searchInputId = useId();

  const filteredEntries = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.customer_name.toLowerCase().includes(q) ||
        e.item_description.toLowerCase().includes(q) ||
        e.entry_type.toLowerCase().includes(q) ||
        e.hsn_code.includes(q) ||
        String(Math.round(e.total_amount)).includes(q)
    );
  }, [entries, entrySearch]);

  const debtors = useMemo(
    () => customers.filter((c) => c.total_due > 0),
    [customers]
  );

  const exportCsv = () => {
    const header =
      [
        "ID",
        "Customer",
        "Item",
        "Type",
        "Mode",
        "HSN",
        "GST%",
        "Total",
        "Paid",
        "Due",
        "VoiceText",
        "CreatedAt",
      ]
        .map(csvCell)
        .join(",") + "\n";
    const rows = entries
      .map((e) =>
        [
          e.id,
          e.customer_name,
          e.item_description,
          e.entry_type,
          e.payment_mode,
          e.hsn_code,
          e.gst_rate,
          e.total_amount,
          e.paid_amount,
          e.due_amount,
          e.raw_voice_text,
          e.created_at,
        ]
          .map(csvCell)
          .join(",")
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `voicekhata-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const panelWrapProps = {
    role: "tabpanel" as const,
    id: `panel-${activeTab}`,
    "aria-labelledby": `tab-${activeTab}`,
  };

  if (activeTab === "engine") {
    return (
      <div {...panelWrapProps}>
        <EnterprisePanel syncVersion={syncVersion} />
      </div>
    );
  }

  if (activeTab === "agents") {
    return (
      <div {...panelWrapProps}>
        <AgentControlPlane
          agentsData={agentsData}
          pendingLogId={busyAgentLogId}
          busyAgentSlug={busyAgentSlug}
          onApprove={onApproveAgent}
          onReject={onRejectAgent}
          onToggleAgent={onToggleAgent}
          onTriggerHeartbeat={onTriggerHeartbeat}
          onResetAgentBudget={onResetAgentBudget}
        />
      </div>
    );
  }

  if (activeTab === "udhari") {
    return (
      <section {...panelWrapProps} className="space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <span className="text-[11px] font-light uppercase tracking-[0.25em] text-zinc-400">
            Udhaar Receivables
          </span>
          <span className="font-mono text-sm font-light text-[#d6c3a5] tabular-nums">
            {formatINR(stats?.total_outstanding || 0)}
          </span>
        </div>

        {debtors.length === 0 ? (
          <div className="rounded-2xl border border-white/10 p-10 text-center text-xs uppercase tracking-[0.2em] text-zinc-500">
            Zero Outstanding
          </div>
        ) : (
          <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.02]">
            {debtors.map((c) => {
              const busy = busyCustomerId === c.id;
              return (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-light tracking-wide text-white">{c.name}</span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                        {c.days_overdue}D DUE
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-500">
                      <span>{c.phone || "—"}</span>
                      {c.bandit && (
                        <span className="text-[10px] uppercase tracking-[0.12em] text-[#d6c3a5]">
                          · {c.bandit.channel.replace("_", " ")} · p={c.bandit.confidence.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-base font-light text-[#d6c3a5] tabular-nums">
                      {formatINR(c.total_due)}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemindCustomer(c.id)}
                      className="ghost-pill inline-flex items-center gap-1.5 px-3 py-1 text-[10px] uppercase tracking-[0.18em] disabled:opacity-40"
                    >
                      WhatsApp
                      <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSettleCustomer(c.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-black transition hover:bg-[#d6c3a5] disabled:opacity-40"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Settle
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  if (activeTab === "gst") {
    const rows = gst?.transactions || [];
    return (
      <section {...panelWrapProps} className="space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5 text-[10px] uppercase tracking-[0.22em] text-zinc-400">
          <span>{gst?.filing_period || "Current Filing Period"}</span>
          <span className="font-mono text-[#d6c3a5] tabular-nums">
            Est. CA Saved {formatINR(gst?.estimated_ca_savings || 0)}
          </span>
        </div>
        <div className="grid grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/10 bg-white/[0.02]">
          <div className="px-4 py-3">
            <div className="text-[10px] uppercase tracking-[0.22em] text-zinc-500">Output</div>
            <div className="mt-1 font-mono text-xl font-light text-white tabular-nums">
              {formatINR(gst?.output_gst || 0)}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[10px] uppercase tracking-[0.22em] text-zinc-500">ITC</div>
            <div className="mt-1 font-mono text-xl font-light text-zinc-200 tabular-nums">
              {formatINR(gst?.input_itc || 0)}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[10px] uppercase tracking-[0.22em] text-[#d6c3a5]">Net Tax</div>
            <div className="mt-1 font-mono text-xl font-light text-[#d6c3a5] tabular-nums">
              {formatINR(gst?.net_payable || 0)}
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
          {rows.length === 0 ? (
            <div className="p-10 text-center text-xs uppercase tracking-[0.2em] text-zinc-500">
              No GST Records
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="gst-table-caption"
              className="table-wrapper max-h-[26rem]"
            >
              <table className="w-full text-left text-xs">
                <caption id="gst-table-caption" className="sr-only">
                  GST HSN Register
                </caption>
                <thead className="sticky top-0 z-10 border-b border-white/10 bg-[#0b0b0e] text-[10px] font-light uppercase tracking-[0.2em] text-zinc-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">Party</th>
                    <th scope="col" className="px-4 py-3">HSN</th>
                    <th scope="col" className="px-4 py-3">Rate</th>
                    <th scope="col" className="px-4 py-3 text-right">Amount</th>
                    <th scope="col" className="px-4 py-3 text-right">Tax</th>
                    <th scope="col" className="px-4 py-3 text-right">Bill</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] tabular-nums">
                  {rows.slice(0, 20).map((row) => (
                    <tr key={row.id} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-3 font-light text-white">{row.customer_name}</td>
                      <td className="px-4 py-3 font-mono text-zinc-400">{row.hsn_code}</td>
                      <td className="px-4 py-3 font-mono text-zinc-400">{row.gst_rate}%</td>
                      <td className="px-4 py-3 text-right font-mono text-white">
                        {formatINR(row.amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#d6c3a5]">
                        {formatINR(row.tax_amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.type !== "expense" && row.type !== "payment" ? (
                          <button
                            type="button"
                            onClick={() => onViewInvoice(row.id)}
                            aria-label={`Open GST invoice for ${row.customer_name}`}
                            className="text-zinc-400 hover:text-white"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : (
                          <span className="font-mono text-zinc-600">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (activeTab === "forecast") {
    const days = forecast?.days || [];
    const maxBal = Math.max(1, ...days.map((d) => d.projected_balance));
    const minBal = Math.min(0, ...days.map((d) => d.projected_balance));
    const range = Math.max(1, maxBal - minBal);
    const points = days
      .map((d, i) => {
        const x = (i / Math.max(1, days.length - 1)) * 600;
        const y = 135 - ((d.projected_balance - minBal) / range) * 115;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    const payScoreVal = forecast?.payscore.score ?? stats?.payscore.score ?? 0;

    return (
      <section {...panelWrapProps} className="space-y-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-[11px] font-light uppercase tracking-[0.22em] text-zinc-400">
              30-Day Liquidity Projection
            </span>
            <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
              {typeof forecast?.gst_days_left === "number" && (
                <span className="text-zinc-400">GSTR-3B · {forecast.gst_days_left}d</span>
              )}
              <span className="text-[#d6c3a5]">PayScore {payScoreVal}/100</span>
            </div>
          </div>

          {days.length === 0 ? (
            <div className="py-12 text-center text-xs uppercase tracking-[0.2em] text-zinc-500">
              Loading Model
            </div>
          ) : (
            <svg
              viewBox="0 0 600 150"
              role="img"
              aria-labelledby="forecast-svg-title forecast-svg-desc"
              className="h-44 w-full"
            >
              <title id="forecast-svg-title">30-Day Projected Cash Balance</title>
              <desc id="forecast-svg-desc">
                Range {formatINR(minBal)} to {formatINR(maxBal)}
              </desc>
              <polyline
                fill="none"
                stroke="#d6c3a5"
                strokeWidth="2"
                strokeLinejoin="round"
                points={points}
              />
            </svg>
          )}

          {days.some((d) => d.festival) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {days
                .filter((d) => d.festival)
                .map((d) => (
                  <span
                    key={d.day}
                    className="rounded-full border border-white/15 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-300"
                  >
                    {d.date || d.day} · {d.festival}
                  </span>
                ))}
            </div>
          )}
          {(forecast?.crunch_warnings?.length ?? 0) > 0 && (
            <div className="mt-3 rounded-xl border border-[#d6c3a5]/30 bg-[#d6c3a5]/10 px-3 py-2 text-[11px] font-light text-[#f5f2eb]">
              {forecast?.crunch_warnings?.[0]}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(forecast?.schemes || []).map((s) => (
            <div key={s.name} className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="text-[10px] uppercase tracking-[0.2em] text-[#d6c3a5]">{s.name}</div>
              <p className="mt-1.5 text-xs font-light text-white">{s.benefit}</p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // Default Tab: Clean Minimalist Ledger Register
  return (
    <section {...panelWrapProps} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-[200px] flex-1 items-center gap-2 border-b border-white/15 pb-1.5 focus-within:border-[#d6c3a5]">
          <Search className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
          <label htmlFor={searchInputId} className="sr-only">
            Filter ledger
          </label>
          <input
            id={searchInputId}
            type="text"
            value={entrySearch}
            onChange={(e) => setEntrySearch(e.target.value)}
            placeholder="Filter ledger..."
            className="w-full bg-transparent text-xs font-light tracking-wide text-white placeholder-zinc-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMorningBriefing}
            disabled={briefingLoading}
            className="ghost-pill inline-flex items-center gap-1.5 px-3 py-1 text-[10px] uppercase tracking-[0.2em] disabled:opacity-40"
          >
            <Volume2 className="h-3 w-3 text-[#d6c3a5]" aria-hidden="true" />
            {briefingLoading ? "..." : "Briefing"}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            aria-label="Export Khata CSV"
            className="ghost-pill inline-flex items-center gap-1.5 px-3 py-1 text-[10px] uppercase tracking-[0.2em]"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            CSV
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
        <div className="max-h-[calc(100dvh-250px)] divide-y divide-white/[0.06] overflow-y-auto">
          {isLoading && entries.length === 0 ? (
            <div className="p-8 text-center text-[11px] uppercase tracking-[0.2em] text-zinc-500">
              Loading
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="p-10 text-center text-[11px] uppercase tracking-[0.2em] text-zinc-500">
              No Entries
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const isCredit = entry.entry_type === "credit";
              const isExpense = entry.entry_type === "expense";
              const canInvoice = !isExpense && entry.entry_type !== "payment";
              return (
                <motion.div
                  key={entry.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="truncate text-sm font-light tracking-wide text-white">
                        {entry.customer_name}
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                        {entry.entry_type}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] font-light text-zinc-500">
                      {entry.item_description} · HSN {entry.hsn_code}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right font-mono tabular-nums">
                      <div
                        className={`text-sm font-light ${
                          isExpense
                            ? "text-zinc-400"
                            : isCredit
                            ? "text-[#d6c3a5]"
                            : "text-white"
                        }`}
                      >
                        {formatINR(entry.total_amount)}
                      </div>
                      {entry.due_amount > 0 && (
                        <div className="text-[10px] text-zinc-500">
                          DUE {formatINR(entry.due_amount)}
                        </div>
                      )}
                    </div>
                    {canInvoice && (
                      <button
                        type="button"
                        onClick={() => onViewInvoice(entry.id)}
                        aria-label={`View GST bill for ${entry.customer_name}`}
                        className="text-zinc-500 transition hover:text-white"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={`Delete entry ${entry.customer_name} ${formatINR(entry.total_amount)}`}
                      className="text-zinc-600 transition hover:text-zinc-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
