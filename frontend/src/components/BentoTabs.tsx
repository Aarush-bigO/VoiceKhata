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
  CustomerRecord,
  DashboardStats,
  ForecastData,
  GstReport,
  LedgerEntry,
  VoiceStage,
} from "@/lib/types";
import { formatINR } from "@/lib/api";
import { SoundboxWidget } from "./SoundboxWidget";

export type AppTab = "khata" | "udhari" | "gst" | "forecast";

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
  lastVoiceReply: string;
  stage: VoiceStage;
  briefingLoading?: boolean;
  busyCustomerId?: number | null;
  onDeleteEntry: (id: number) => void;
  onSettleCustomer: (id: number) => void;
  onRemindCustomer: (id: number) => void;
  onViewInvoice: (entryId: number) => void;
  onMorningBriefing: () => void;
}

export function BentoTabs({
  activeTab,
  isLoading = false,
  stats,
  entries,
  customers,
  gst,
  forecast,
  lastVoiceReply,
  stage,
  briefingLoading = false,
  busyCustomerId = null,
  onDeleteEntry,
  onSettleCustomer,
  onRemindCustomer,
  onViewInvoice,
  onMorningBriefing,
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

  if (activeTab === "udhari") {
    return (
      <section {...panelWrapProps} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#121420] p-4">
          <div>
            <h2 className="text-base font-bold text-white">Smart Udhaar Book</h2>
            <p className="text-xs text-zinc-400">
              NPCI UPI links + 3-tier Hindi WhatsApp escalation
            </p>
          </div>
          <div className="font-mono text-sm font-bold text-orange-300">
            Pending: {formatINR(stats?.total_outstanding || 0)}
          </div>
        </div>

        {debtors.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-zinc-300">
            Sab clear hai! Say &ldquo;Sharma ji ka 1500 udhaar&rdquo; to add credit entries.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {debtors.map((c) => {
              const busy = busyCustomerId === c.id;
              return (
                <div
                  key={c.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#131523] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-white">{c.name}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-xs ${
                            c.days_overdue >= 5
                              ? "bg-red-500/20 text-red-200"
                              : "bg-amber-500/20 text-amber-200"
                          }`}
                        >
                          {c.days_overdue}d due
                        </span>
                        {c.tone && (
                          <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                            {c.tone}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-zinc-400">
                        {c.phone || "Phone not set"}
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-lg font-bold text-orange-300">
                        {formatINR(c.total_due)}
                      </div>
                      <div className="text-xs text-zinc-400">
                        Reminders: {c.reminder_count}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-black/40 p-2.5 text-xs text-zinc-200">
                    &ldquo;Namaste {c.name} ji, aapka {formatINR(c.total_due)} baaki hai. UPI link:{" "}
                    <span className="break-all font-mono text-cyan-300">
                      {c.upi_uri || `upi://pay?pa=voicekhata@upi&am=${c.total_due}`}
                    </span>
                    &rdquo;
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemindCustomer(c.id)}
                      className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Log &amp; Open WhatsApp
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSettleCustomer(c.id)}
                      className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-600 disabled:opacity-50"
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
          <div className="rounded-2xl border border-white/10 bg-[#121420] p-4">
            <div className="text-xs text-zinc-400">Output GST (Sales)</div>
            <div className="mt-1 font-mono text-2xl font-bold text-white">
              {formatINR(gst?.output_gst || 0)}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#121420] p-4">
            <div className="text-xs text-zinc-400">Input Tax Credit (ITC)</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-300">
              {formatINR(gst?.input_itc || 0)}
            </div>
          </div>
          <div className="rounded-2xl border border-orange-500/35 bg-orange-500/10 p-4">
            <div className="text-xs text-orange-200">
              Net GSTR-3B ({gst?.filing_period || "Current"})
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-orange-200">
              {formatINR(gst?.net_payable || 0)}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#121420]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <FileText className="h-4 w-4 text-orange-400" aria-hidden="true" />
              Auto-Classified HSN Ledger
            </div>
            <span className="font-mono text-xs text-emerald-300">
              Est. Savings: {formatINR(gst?.estimated_ca_savings || 34000)}/yr vs CA
            </span>
          </div>

          {rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              No GST transactions logged yet. Speak a sale or expense command to classify HSN tags automatically.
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
                  Auto-classified HSN GST transaction ledger
                </caption>
                <thead className="sticky top-0 z-10 border-b border-white/10 bg-[#0d0e17] font-mono text-xs uppercase text-zinc-300">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">Party</th>
                    <th scope="col" className="px-4 py-2.5">Goods / Service</th>
                    <th scope="col" className="px-4 py-2.5">HSN</th>
                    <th scope="col" className="px-4 py-2.5">Rate</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Tax</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rows.slice(0, 20).map((row) => (
                    <tr key={row.id} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-2.5 font-medium text-white">{row.customer_name}</td>
                      <td className="px-4 py-2.5 text-zinc-300">{row.item}</td>
                      <td className="px-4 py-2.5 font-mono text-purple-300">{row.hsn_code}</td>
                      <td className="px-4 py-2.5 font-mono text-zinc-300">{row.gst_rate}%</td>
                      <td className="px-4 py-2.5 text-right font-mono text-zinc-200">
                        {formatINR(row.amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-orange-300">
                        {formatINR(row.tax_amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.type !== "expense" && row.type !== "payment" ? (
                          <button
                            type="button"
                            onClick={() => onViewInvoice(row.id)}
                            aria-label={`Open GST invoice for ${row.customer_name}`}
                            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 font-mono text-xs text-zinc-200 hover:bg-white/10"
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#121420] p-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <h2 className="text-sm font-bold text-white">
                  30-Day Rolling Cash Flow &amp; Festival Projection
                </h2>
              </div>
              {typeof forecast?.gst_days_left === "number" && (
                <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1 font-mono text-xs text-cyan-200">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  GSTR-3B due in {forecast.gst_days_left}d
                </span>
              )}
            </div>

            {days.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-white/10 p-8 text-center text-xs text-zinc-400">
                Loading rolling cash flow model...
              </div>
            ) : (
              <div className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-black/45 p-3">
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
                    stroke="#fb923c"
                    strokeWidth="3"
                    strokeLinejoin="round"
                    points={points}
                  />
                </svg>

                {(forecast?.crunch_warnings || []).length > 0 && (
                  <div className="mt-2 space-y-1">
                    {forecast?.crunch_warnings?.map((w) => (
                      <div
                        key={w}
                        className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-200"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap gap-2">
                  {days
                    .filter((d) => d.festival)
                    .map((d) => (
                      <span
                        key={d.day}
                        className="rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono text-xs text-amber-200"
                      >
                        {d.date || d.day}: {d.festival} ({formatINR(d.predicted_income)})
                      </span>
                    ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#121420] p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Award className="h-4 w-4 text-yellow-300" aria-hidden="true" />
              PayScore Micro-Credit Engine
            </div>
            <div className="my-4 flex flex-col items-center justify-center rounded-2xl border border-yellow-500/25 bg-yellow-500/[0.06] py-5">
              <div className="font-mono text-4xl font-extrabold text-yellow-200">
                {payScoreVal}
                <span className="text-lg text-zinc-400">/100</span>
              </div>
              <div className="mt-1 text-xs font-semibold text-emerald-300">
                {forecast?.payscore.tier || "Calculating..."}
              </div>
              <div className="mt-1 font-mono text-xs text-zinc-300">
                Limit unlocked: {formatINR(forecast?.payscore.eligible_loan_inr || 0)}
              </div>
            </div>
            <div className="space-y-1.5 font-mono text-xs text-zinc-300">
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
            <div key={s.name} className="rounded-2xl border border-white/10 bg-[#121420] p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-cyan-200">
                <Landmark className="h-4 w-4" aria-hidden="true" />
                {s.name}
              </div>
              <p className="mt-2 text-xs font-medium text-white">{s.benefit}</p>
              <p className="mt-1 text-xs text-zinc-400">{s.eligibility}</p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // Default Tab: Kirana Studio & 3-Column Bento Grid
  const payScoreDisplay = stats?.payscore?.score ?? 0;

  return (
    <section {...panelWrapProps} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* COL 1: Live Ledger Feed + Hinglish AI Nudge */}
      <div className="flex flex-col gap-4 lg:col-span-1">
        <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-orange-500/15 to-amber-500/5 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-200">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Apni Awaaz — AI Business Nudge
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-100">
            {isLoading
              ? "Loading merchant summary..."
              : stats?.hinglish_nudge ||
                "Boliye 'Aaj kaisa raha' aur turant P&L aur udhaar ka hisaab suniye."}
          </p>
        </div>

        <div className="flex-1 rounded-2xl border border-white/10 bg-[#121420] p-4">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <BookOpen className="h-4 w-4 text-orange-400" aria-hidden="true" />
              Live Khata Entries
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-zinc-400">
                {filteredEntries.length} records
              </span>
              <button
                type="button"
                onClick={exportCsv}
                aria-label="Export Khata CSV"
                className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-xs text-zinc-200 transition hover:bg-white/10"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                CSV
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-white/15 bg-black/40 px-3 py-1.5 focus-within:ring-2 focus-within:ring-orange-400">
            <Search className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            <label htmlFor={searchInputId} className="sr-only">
              Filter Khata entries by customer, item, or HSN code
            </label>
            <input
              id={searchInputId}
              type="text"
              value={entrySearch}
              onChange={(e) => setEntrySearch(e.target.value)}
              placeholder="Filter by customer, item, HSN..."
              className="w-full bg-transparent text-xs text-white placeholder-zinc-400 focus:outline-none"
            />
          </div>

          <div className="mt-3 max-h-[22rem] space-y-2.5 overflow-y-auto pr-1">
            {isLoading && entries.length === 0 ? (
              <div className="space-y-2">
                {[1, 2, 3].map((s) => (
                  <div key={s} className="h-14 animate-pulse rounded-xl bg-white/5" />
                ))}
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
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
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="entry-card flex items-start justify-between gap-2 rounded-xl border border-white/10 border-l-2 border-l-transparent bg-black/40 p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isExpense || isCredit ? (
                          <ArrowUpRight
                            aria-hidden="true"
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isCredit ? "text-amber-300" : "text-red-400"
                            }`}
                          />
                        ) : (
                          <ArrowDownLeft aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        )}
                        <span className="truncate text-xs font-semibold text-white">
                          {entry.customer_name}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] uppercase text-zinc-200">
                          {entry.entry_type}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-400">
                        {entry.item_description} • HSN {entry.hsn_code}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="text-right font-mono">
                        <div
                          className={`text-xs font-bold ${
                            isExpense
                              ? "text-red-300"
                              : isCredit
                              ? "text-amber-200"
                              : "text-emerald-300"
                          }`}
                        >
                          {formatINR(entry.total_amount)}
                        </div>
                        {entry.due_amount > 0 && (
                          <div className="text-[11px] text-red-300">
                            Due {formatINR(entry.due_amount)}
                          </div>
                        )}
                      </div>
                      {canInvoice && (
                        <button
                          type="button"
                          onClick={() => onViewInvoice(entry.id)}
                          aria-label={`View GST bill for ${entry.customer_name}`}
                          className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-cyan-300"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label={`Delete entry ${entry.customer_name} ${formatINR(entry.total_amount)}`}
                        className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-red-500/20 hover:text-red-300"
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
      </div>

      {/* COL 2: Top Debtors & Quick Udhaar Actions */}
      <div className="rounded-2xl border border-white/10 bg-[#121420] p-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <IndianRupee className="h-4 w-4 text-amber-400" aria-hidden="true" />
            Top Udhaar Debtors
          </div>
          <span className="font-mono text-xs text-amber-200">
            {formatINR(stats?.total_outstanding || 0)}
          </span>
        </div>

        <div className="mt-3 space-y-2.5">
          {isLoading && !stats ? (
            <div className="space-y-2">
              {[1, 2].map((s) => (
                <div key={s} className="h-14 animate-pulse rounded-xl bg-white/5" />
              ))}
            </div>
          ) : (stats?.top_debtors || []).length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
              No pending udhaar right now!
            </div>
          ) : (
            (stats?.top_debtors || []).map((d) => {
              const busy = busyCustomerId === d.id;
              return (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 p-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-white">{d.name}</div>
                    <div className="font-mono text-xs text-zinc-400">
                      {d.days_overdue}d due • {d.reminder_count} sent
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-orange-300">
                      {formatINR(d.due)}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemindCustomer(d.id)}
                      aria-label={`Send WhatsApp reminder to ${d.name}`}
                      className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 p-1.5 text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSettleCustomer(d.id)}
                      aria-label={`Mark ${d.name} udhaar paid`}
                      className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg bg-emerald-700 p-1.5 text-white transition hover:bg-emerald-600 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* COL 3: Soundbox Simulator + PayScore Quick Card */}
      <div className="flex flex-col gap-4">
        <SoundboxWidget
          lastMessage={lastVoiceReply}
          stage={stage}
          onMorningBriefing={onMorningBriefing}
          briefingLoading={briefingLoading}
        />

        <div className="rounded-2xl border border-white/10 bg-[#121420] p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Award className="h-4 w-4 text-yellow-300" aria-hidden="true" />
              PayScore Credit Meter
            </div>
            <span className="font-mono text-lg font-extrabold text-yellow-200">
              {stats ? `${payScoreDisplay}/100` : "—"}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="PayScore credit meter"
            aria-valuenow={payScoreDisplay}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-black/50"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-emerald-400 transition-all duration-500"
              style={{ width: `${payScoreDisplay}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between font-mono text-xs text-zinc-400">
            <span>{stats?.payscore?.tier || "Loading..."}</span>
            <span>UPI Mix: {stats?.payscore?.digital_mix_pct ?? 0}%</span>
          </div>
        </div>
      </div>
    </section>
  );
}
