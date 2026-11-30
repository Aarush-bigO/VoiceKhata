"use client";

import React, { useId, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarClock,
  Check,
  Download,
  ExternalLink,
  FileText,
  IndianRupee,
  Landmark,
  MessageCircle,
  Printer,
  Search,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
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
import { SoundboxWidget } from "./SoundboxWidget";
import { AgentControlPlane } from "./AgentControlPlane";

export type AppTab = "khata" | "udhari" | "gst" | "forecast" | "agents";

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
  stats,
  entries,
  customers,
  gst,
  forecast,
  agentsData,
  lastVoiceReply,
  stage,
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
        e.hsn_code.includes(q)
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
        <div className="khata-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <div>
            <h2 className="text-base font-extrabold text-zinc-950">Smart Udhaar Book</h2>
            <p className="text-xs text-zinc-600">
              NPCI UPI payment links + 3-tier Hindi WhatsApp escalation
            </p>
          </div>
          <div className="rounded-lg border-[1.5px] border-zinc-900 bg-[#fde6dc] px-3 py-1.5 font-mono text-sm font-extrabold text-[#9a2810] tabular-nums">
            Pending: {formatINR(stats?.total_outstanding || 0)}
          </div>
        </div>

        {debtors.length === 0 ? (
          <div className="khata-card rounded-2xl p-8 text-center text-sm text-zinc-700">
            Sab clear hai! Say &ldquo;Sharma ji ka 1500 udhaar&rdquo; to add credit entries.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {debtors.map((c) => {
              const busy = busyCustomerId === c.id;
              return (
                <div
                  key={c.id}
                  className="khata-card flex flex-col justify-between gap-3 rounded-2xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-extrabold text-zinc-950">{c.name}</h3>
                        <span
                          className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${
                            c.days_overdue >= 5
                              ? "border-red-900/40 bg-red-100 text-red-950"
                              : "border-amber-900/40 bg-amber-100 text-amber-950"
                          }`}
                        >
                          {c.days_overdue}d due
                        </span>
                        {c.tone && (
                          <span className="rounded border border-zinc-300 bg-[#EFE8DA] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-800">
                            {c.tone}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-zinc-600">
                        {c.phone || "Phone not set"}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-lg font-extrabold text-[#c83718]">
                        {formatINR(c.total_due)}
                      </div>
                      <div className="text-[11px] text-zinc-600">
                        Reminders: {c.reminder_count}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-900/20 bg-[#FFFDF8] p-2.5 text-xs text-zinc-800">
                    &ldquo;Namaste {c.name} ji, aapka {formatINR(c.total_due)} baaki hai. UPI link:{" "}
                    <span className="break-all font-mono text-sky-800 underline">
                      {c.upi_uri || `upi://pay?pa=voicekhata@upi&am=${c.total_due}`}
                    </span>
                    &rdquo;
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemindCustomer(c.id)}
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-zinc-900 bg-[#EFE8DA] px-3 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-[#e4dac5] disabled:opacity-50"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                      Log &amp; WhatsApp
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSettleCustomer(c.id)}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-zinc-900 bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Mark Paid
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="khata-card rounded-2xl p-4">
            <div className="font-mono text-[11px] font-bold uppercase text-zinc-600">
              Output GST (Sales)
            </div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-zinc-950 tabular-nums">
              {formatINR(gst?.output_gst || 0)}
            </div>
          </div>
          <div className="khata-card rounded-2xl p-4">
            <div className="font-mono text-[11px] font-bold uppercase text-zinc-600">
              Input Tax Credit (ITC)
            </div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-800 tabular-nums">
              {formatINR(gst?.input_itc || 0)}
            </div>
          </div>
          <div className="khata-card rounded-2xl !bg-[#fde6dc] p-4">
            <div className="font-mono text-[11px] font-bold uppercase text-[#9a2810]">
              Net GSTR-3B ({gst?.filing_period || "Current"})
            </div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#9a2810] tabular-nums">
              {formatINR(gst?.net_payable || 0)}
            </div>
          </div>
        </div>

        <div className="khata-card overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-zinc-900 bg-[#FFFDF8] px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-zinc-950">
              <FileText className="h-4 w-4 text-[#c83718]" aria-hidden="true" />
              Auto-Classified HSN Register
            </div>
            <span className="rounded border border-emerald-900/30 bg-emerald-100 px-2 py-0.5 font-mono text-xs font-bold text-emerald-950">
              Est. Savings: {formatINR(gst?.estimated_ca_savings || 34000)}/yr vs CA
            </span>
          </div>

          {rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-600">
              No GST transactions logged yet. Speak a sale or expense command to classify HSN tags automatically.
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="gst-table-caption"
              className="table-wrapper max-h-[28rem]"
            >
              <table className="w-full text-left text-xs">
                <caption id="gst-table-caption" className="sr-only">
                  Auto-classified HSN GST transaction ledger
                </caption>
                <thead className="sticky top-0 z-10 border-b-[1.5px] border-zinc-900 bg-[#EFE8DA] font-mono text-[11px] font-bold uppercase text-zinc-900">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">Party</th>
                    <th scope="col" className="px-4 py-2.5">Goods / Service</th>
                    <th scope="col" className="px-4 py-2.5">HSN</th>
                    <th scope="col" className="px-4 py-2.5">Rate</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Tax</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Bill</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 bg-white tabular-nums">
                  {rows.slice(0, 20).map((row) => (
                    <tr key={row.id} className="hover:bg-[#FFF8EF]">
                      <td className="px-4 py-2.5 font-bold text-zinc-950">{row.customer_name}</td>
                      <td className="px-4 py-2.5 text-zinc-700">{row.item}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-blue-900">
                        {row.hsn_code}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-zinc-700">{row.gst_rate}%</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-zinc-950">
                        {formatINR(row.amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-[#c83718]">
                        {formatINR(row.tax_amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.type !== "expense" && row.type !== "payment" ? (
                          <button
                            type="button"
                            onClick={() => onViewInvoice(row.id)}
                            aria-label={`Open GST invoice for ${row.customer_name}`}
                            className="inline-flex items-center gap-1 rounded border border-zinc-900 bg-[#FFFDF8] px-2 py-1 font-mono text-[11px] font-bold text-zinc-900 hover:bg-[#fde6dc]"
                          >
                            <Printer className="h-3 w-3" aria-hidden="true" />
                            Bill
                          </button>
                        ) : (
                          <span className="font-mono text-zinc-400">—</span>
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
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="khata-card rounded-2xl p-4 xl:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-zinc-950">
                  30-Day Rolling Cash Flow &amp; Festival Projection
                </h2>
              </div>
              {typeof forecast?.gst_days_left === "number" && (
                <span className="inline-flex items-center gap-1 rounded-md border border-zinc-900 bg-[#E0F2FE] px-2.5 py-1 font-mono text-xs font-bold text-sky-950">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  GSTR-3B due in {forecast.gst_days_left}d
                </span>
              )}
            </div>

            {days.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-zinc-400 p-8 text-center text-xs text-zinc-600">
                Loading rolling cash flow model...
              </div>
            ) : (
              <div className="mt-4 overflow-hidden rounded-xl border-[1.5px] border-zinc-900 bg-[#FFFDF8] p-3">
                <svg
                  viewBox="0 0 600 150"
                  role="img"
                  aria-labelledby="forecast-svg-title forecast-svg-desc"
                  className="h-40 w-full"
                >
                  <title id="forecast-svg-title">30-Day Projected Cash Balance Curve</title>
                  <desc id="forecast-svg-desc">
                    Projected balance ranges from {formatINR(minBal)} to {formatINR(maxBal)} over the next 30 days.
                  </desc>
                  <polyline
                    fill="none"
                    stroke="#c83718"
                    strokeWidth="3.5"
                    strokeLinejoin="round"
                    points={points}
                  />
                </svg>

                {(forecast?.crunch_warnings || []).length > 0 && (
                  <div className="mt-2 space-y-1">
                    {forecast?.crunch_warnings?.map((w) => (
                      <div
                        key={w}
                        className="flex items-center gap-2 rounded-lg border border-red-900/40 bg-red-100 px-2.5 py-1.5 text-xs font-semibold text-red-950"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {days
                    .filter((d) => d.festival)
                    .map((d) => (
                      <span
                        key={d.day}
                        className="rounded border border-amber-900/40 bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-950"
                      >
                        {d.date || d.day}: {d.festival} ({formatINR(d.predicted_income)})
                      </span>
                    ))}
                </div>
              </div>
            )}
          </div>

          <div className="khata-card rounded-2xl p-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-zinc-950">
              <Award className="h-4 w-4 text-[#c83718]" aria-hidden="true" />
              PayScore Credit Engine
            </div>
            <div className="my-4 flex flex-col items-center justify-center rounded-xl border-[1.5px] border-zinc-900 bg-[#FEF3C7] py-5">
              <div className="font-mono text-4xl font-extrabold text-zinc-950 tabular-nums">
                {payScoreVal}
                <span className="text-lg text-zinc-600">/100</span>
              </div>
              <div className="mt-1 text-xs font-bold text-emerald-900">
                {forecast?.payscore.tier || "Calculating..."}
              </div>
              <div className="mt-1 font-mono text-xs font-semibold text-zinc-800">
                Limit: {formatINR(forecast?.payscore.eligible_loan_inr || 0)}
              </div>
            </div>
            <div className="space-y-1.5 font-mono text-xs font-semibold text-zinc-800 tabular-nums">
              <div className="flex justify-between">
                <span>Repayment Velocity</span>
                <span>{forecast?.payscore.repayment_pct ?? 0}%</span>
              </div>
              <div className="flex justify-between">
                <span>Digital UPI Mix</span>
                <span>{forecast?.payscore.digital_mix_pct ?? 0}%</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {(forecast?.schemes || []).map((s) => (
            <div key={s.name} className="khata-card rounded-2xl p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-900">
                <Landmark className="h-4 w-4" aria-hidden="true" />
                {s.name}
              </div>
              <p className="mt-2 text-xs font-bold text-zinc-950">{s.benefit}</p>
              <p className="mt-1 text-xs text-zinc-600">{s.eligibility}</p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // Default Tab: Split-Workbook Bahi-Khata Register + Soundbox + Top Debtors
  const payScoreDisplay = stats?.payscore?.score ?? 0;

  return (
    <section {...panelWrapProps} className="space-y-4">
      {/* Apni Awaaz Daily CFO Digest Strip */}
      <div className="khata-card-soft rounded-xl border-l-4 !border-l-[#c83718] px-4 py-3 shadow-[2px_2px_0_#18181B]">
        <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#c83718]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Apni Awaaz — AI CFO Tip
        </div>
        <p className="mt-1 text-xs font-semibold leading-relaxed text-zinc-900">
          {isLoading
            ? "Loading merchant summary..."
            : stats?.hinglish_nudge ||
              "Boliye 'Aaj kaisa raha' aur turant P&L aur udhaar ka hisaab suniye."}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        {/* Live Bahi-Khata Register */}
        <div className="khata-card rounded-2xl p-4 xl:col-span-3">
          <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-zinc-900 pb-2.5">
            <div className="flex items-center gap-2 text-sm font-extrabold text-zinc-950">
              <BookOpen className="h-4 w-4 text-[#c83718]" aria-hidden="true" />
              Roznamcha · Live Khata
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-zinc-600">
                {filteredEntries.length} rows
              </span>
              <button
                type="button"
                onClick={exportCsv}
                aria-label="Export Khata CSV"
                className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-zinc-900 bg-[#EFE8DA] px-2 py-1 text-xs font-bold text-zinc-900 transition hover:bg-[#e5dbc6]"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                CSV
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2 rounded-lg border-[1.5px] border-zinc-900 bg-[#FFFDF8] px-3 py-1.5">
            <Search className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            <label htmlFor={searchInputId} className="sr-only">
              Filter Khata entries by customer, item, or HSN code
            </label>
            <input
              id={searchInputId}
              type="text"
              value={entrySearch}
              onChange={(e) => setEntrySearch(e.target.value)}
              placeholder="Search customer, item, HSN..."
              className="w-full bg-transparent text-xs font-medium text-zinc-950 placeholder-zinc-500 focus:outline-none"
            />
          </div>

          <div className="mt-3 max-h-[26rem] space-y-2 overflow-y-auto pr-1">
            {isLoading && entries.length === 0 ? (
              <div className="space-y-2">
                {[1, 2, 3].map((s) => (
                  <div key={s} className="h-14 animate-pulse rounded-xl bg-zinc-200/80" />
                ))}
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-400 p-6 text-center text-xs text-zinc-600">
                No matching khata entries found.
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isCredit = entry.entry_type === "credit";
                const isExpense = entry.entry_type === "expense";
                const canInvoice = !isExpense && entry.entry_type !== "payment";
                return (
                  <motion.div
                    key={entry.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="entry-card flex items-start justify-between gap-2 rounded-xl border border-zinc-900/20 border-l-4 border-l-zinc-900/30 bg-[#FFFDF8] p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isExpense || isCredit ? (
                          <ArrowUpRight
                            aria-hidden="true"
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isCredit ? "text-amber-700" : "text-red-700"
                            }`}
                          />
                        ) : (
                          <ArrowDownLeft
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                          />
                        )}
                        <span className="truncate text-xs font-extrabold text-zinc-950">
                          {entry.customer_name}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            isExpense
                              ? "bg-red-100 text-red-950"
                              : isCredit
                              ? "bg-amber-100 text-amber-950"
                              : "bg-emerald-100 text-emerald-950"
                          }`}
                        >
                          {entry.entry_type}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-600">
                        {entry.item_description} • HSN {entry.hsn_code}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <div className="text-right font-mono tabular-nums">
                        <div
                          className={`text-xs font-extrabold ${
                            isExpense
                              ? "text-red-800"
                              : isCredit
                              ? "text-amber-800"
                              : "text-emerald-800"
                          }`}
                        >
                          {formatINR(entry.total_amount)}
                        </div>
                        {entry.due_amount > 0 && (
                          <div className="text-[10px] font-bold text-[#c83718]">
                            Due {formatINR(entry.due_amount)}
                          </div>
                        )}
                      </div>
                      {canInvoice && (
                        <button
                          type="button"
                          onClick={() => onViewInvoice(entry.id)}
                          aria-label={`View GST bill for ${entry.customer_name}`}
                          className="rounded-lg p-1.5 text-zinc-700 transition hover:bg-zinc-200/70 hover:text-zinc-950"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label={`Delete entry ${entry.customer_name} ${formatINR(entry.total_amount)}`}
                        className="rounded-lg p-1.5 text-zinc-600 transition hover:bg-red-100 hover:text-red-900"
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

        {/* Right Sidecar Column inside Workbench: Debtors + Soundbox + PayScore */}
        <div className="flex flex-col gap-4 xl:col-span-2">
          <SoundboxWidget
            lastMessage={lastVoiceReply}
            stage={stage}
            onMorningBriefing={onMorningBriefing}
            briefingLoading={briefingLoading}
          />

          <div className="khata-card rounded-2xl p-4">
            <div className="flex items-center justify-between border-b-[1.5px] border-zinc-900 pb-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                <IndianRupee className="h-3.5 w-3.5 text-[#c83718]" aria-hidden="true" />
                Top Udhaar Accounts
              </div>
              <span className="font-mono text-xs font-extrabold text-[#c83718] tabular-nums">
                {formatINR(stats?.total_outstanding || 0)}
              </span>
            </div>

            <div className="mt-2.5 space-y-2">
              {isLoading && !stats ? (
                <div className="h-14 animate-pulse rounded-xl bg-zinc-200/80" />
              ) : (stats?.top_debtors || []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-400 p-4 text-center text-xs text-zinc-600">
                  Zero pending udhaar!
                </div>
              ) : (
                (stats?.top_debtors || []).slice(0, 3).map((d) => {
                  const busy = busyCustomerId === d.id;
                  return (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-900/20 bg-[#FFFDF8] p-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-zinc-950">
                          {d.name}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-600">
                          {d.days_overdue}d due • {d.reminder_count} sent
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="font-mono text-xs font-extrabold text-[#c83718] tabular-nums">
                          {formatINR(d.due)}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onRemindCustomer(d.id)}
                          aria-label={`Send WhatsApp reminder to ${d.name}`}
                          className="inline-flex min-h-[26px] min-w-[26px] items-center justify-center rounded border border-zinc-900 bg-[#EFE8DA] p-1 text-zinc-900 hover:bg-[#e5dbc6] disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onSettleCustomer(d.id)}
                          aria-label={`Mark ${d.name} udhaar paid`}
                          className="inline-flex min-h-[26px] min-w-[26px] items-center justify-center rounded border border-zinc-900 bg-emerald-700 p-1 text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="khata-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                <Award className="h-4 w-4 text-[#c83718]" aria-hidden="true" />
                PayScore Credit Meter
              </div>
              <span className="font-mono text-base font-extrabold text-zinc-950 tabular-nums">
                {stats ? `${payScoreDisplay}/100` : "—"}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="PayScore credit meter"
              aria-valuenow={payScoreDisplay}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-2 h-2.5 w-full overflow-hidden rounded-full border border-zinc-900 bg-[#EFE8DA]"
            >
              <div
                className="h-full bg-gradient-to-r from-[#c83718] via-amber-500 to-emerald-600 transition-all duration-500"
                style={{ width: `${payScoreDisplay}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] font-semibold text-zinc-600">
              <span>{stats?.payscore?.tier || "Loading..."}</span>
              <span>UPI: {stats?.payscore?.digital_mix_pct ?? 0}%</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
