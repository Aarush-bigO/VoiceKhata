"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  Clock,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Target,
  XCircle,
  Zap,
} from "lucide-react";
import type { AgentsResponse } from "@/lib/types";
import { formatINR } from "@/lib/api";

interface AgentControlPlaneProps {
  agentsData: AgentsResponse | null;
  pendingLogId?: number | null;
  busyAgentSlug?: string | null;
  onApprove: (logId: number) => void;
  onReject: (logId: number) => void;
  onToggleAgent: (slug: string, nextStatus: "active" | "paused") => void;
  onTriggerHeartbeat: (slug: string) => void;
  onResetAgentBudget: (slug: string, currentCap: number) => void;
}

type FeedFilter = "all" | "awaiting_approval";

export function AgentControlPlane({
  agentsData,
  pendingLogId = null,
  busyAgentSlug = null,
  onApprove,
  onReject,
  onToggleAgent,
  onTriggerHeartbeat,
  onResetAgentBudget,
}: AgentControlPlaneProps) {
  const roster = agentsData?.roster || [];
  const logs = agentsData?.logs || [];
  const companyGoal =
    agentsData?.company_goal || "Zero Udhaar Leakage & 100% GSTR-3B Readiness";

  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");
  const [selectedAgentName, setSelectedAgentName] = useState<string | null>(null);

  const pendingCount = useMemo(
    () => logs.filter((l) => l.status === "awaiting_approval").length,
    [logs]
  );
  const activeAgentsCount = useMemo(
    () => roster.filter((a) => a.status === "active").length,
    [roster]
  );

  const visibleLogs = useMemo(() => {
    return logs.filter((l) => {
      if (feedFilter === "awaiting_approval" && l.status !== "awaiting_approval") return false;
      if (selectedAgentName && l.agent_name !== selectedAgentName) return false;
      return true;
    });
  }, [feedFilter, logs, selectedAgentName]);

  return (
    <section
      aria-label="AI Business Team Control Plane"
      className="khata-card rounded-2xl p-4 sm:p-5"
    >
      {/* Paperclip Header & Goal Alignment Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-zinc-900 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border-[1.5px] border-zinc-900 bg-[#fde6dc] text-[#c83718]">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-zinc-950">
              AI Business Team — Paperclip Control Plane
            </h2>
            <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-zinc-700">
              <Target className="h-3.5 w-3.5 text-[#c83718]" aria-hidden="true" />
              <span>Goal: {companyGoal}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold">
          <span className="rounded-md border border-emerald-900 bg-emerald-100 px-2.5 py-1 text-emerald-950">
            {activeAgentsCount}/{roster.length || 5} ACTIVE
          </span>
          {pendingCount > 0 && (
            <span className="rounded-md border border-amber-900 bg-amber-100 px-2.5 py-1 text-amber-950">
              {pendingCount} AWAITING APPROVAL
            </span>
          )}
        </div>
      </div>

      {/* Org Hierarchy & Interactive Agent Lifecycle Grid */}
      {roster.length > 0 ? (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {roster.map((agent) => {
            const isActive = agent.status === "active";
            const isCapped = agent.status === "budget_exceeded";
            const isPaused = agent.status === "paused";
            const busy = busyAgentSlug === agent.slug;
            const cap = Math.max(1, agent.monthly_budget_units || 100);
            const used = Math.max(0, agent.units_used || 0);
            const pct = Math.min(100, Math.round((used / cap) * 100));
            const isSelected = selectedAgentName === agent.name;

            return (
              <div
                key={agent.slug || agent.name}
                className={`flex flex-col justify-between rounded-xl border-[1.5px] p-3 transition ${
                  isSelected
                    ? "border-[#c83718] bg-[#FFF5F0] shadow-[2px_2px_0_#c83718]"
                    : isCapped
                    ? "border-red-900 bg-red-50"
                    : isPaused
                    ? "border-zinc-500 bg-zinc-100/80"
                    : "border-zinc-900 bg-[#FFFDF8]"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedAgentName((cur) => (cur === agent.name ? null : agent.name))
                      }
                      aria-pressed={isSelected}
                      title="Filter audit feed by this agent"
                      className="min-w-0 text-left hover:text-[#c83718]"
                    >
                      <span className="block truncate text-xs font-extrabold text-zinc-950">
                        {agent.name}
                      </span>
                    </button>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        isActive
                          ? "border-emerald-900/40 bg-emerald-100 text-emerald-950"
                          : isCapped
                          ? "border-red-900/40 bg-red-100 text-red-950"
                          : "border-amber-900/40 bg-amber-100 text-amber-950"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          isActive
                            ? "bg-emerald-700"
                            : isCapped
                            ? "bg-red-700"
                            : "bg-amber-700"
                        }`}
                      />
                      {isCapped ? "CAPPED" : agent.status}
                    </span>
                  </div>

                  <p className="mt-0.5 truncate text-xs text-zinc-700">{agent.role}</p>

                  {agent.reports_to && (
                    <p className="mt-1 flex items-center gap-1 truncate font-mono text-[10px] text-zinc-600">
                      <GitBranch className="h-3 w-3 shrink-0 text-zinc-500" aria-hidden="true" />
                      <span>Reports to: {agent.reports_to}</span>
                    </p>
                  )}

                  {/* Budget / Quota Utilization Meter */}
                  <div className="mt-2.5">
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px] font-semibold text-zinc-700">
                      <span>{agent.budget_cap}</span>
                      <span className="tabular-nums">
                        {used}/{cap} runs
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${agent.name} budget utilization`}
                      aria-valuenow={used}
                      aria-valuemin={0}
                      aria-valuemax={cap}
                      className="h-2 w-full overflow-hidden rounded-full border border-zinc-900 bg-white"
                    >
                      <div
                        className={`h-full transition-all ${
                          pct >= 95
                            ? "bg-red-600"
                            : pct >= 75
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Telemetry & Heartbeat / Lifecycle Controls */}
                <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-zinc-900/15 pt-2">
                  <span className="font-mono text-[10px] font-semibold text-zinc-600 tabular-nums">
                    {agent.runs_count ?? 0} logs • {agent.avg_latency_ms ?? 10}ms
                  </span>
                  <div className="flex items-center gap-1">
                    {isCapped ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onResetAgentBudget(agent.slug, cap)}
                        aria-label={`Raise and reset budget for ${agent.name}`}
                        className="inline-flex min-h-[26px] items-center gap-1 rounded border border-red-900 bg-red-100 px-2 py-0.5 font-mono text-[10px] font-bold text-red-950 hover:bg-red-200 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Reset Cap
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busy || !isActive}
                          onClick={() => onTriggerHeartbeat(agent.slug)}
                          aria-label={`Run heartbeat for ${agent.name}`}
                          title={
                            isActive
                              ? "Run Paperclip heartbeat now"
                              : "Resume agent to run heartbeat"
                          }
                          className="inline-flex min-h-[26px] items-center gap-1 rounded border border-zinc-900 bg-[#fde6dc] px-2 py-0.5 font-mono text-[10px] font-bold text-[#9a2810] hover:bg-orange-200 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Activity className="h-3 w-3" aria-hidden="true" />
                          Beat
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onToggleAgent(agent.slug, isActive ? "paused" : "active")
                          }
                          aria-label={`${isActive ? "Pause" : "Resume"} ${agent.name}`}
                          title={isActive ? "Pause agent" : "Resume agent"}
                          className="inline-flex min-h-[26px] items-center justify-center rounded border border-zinc-900/40 bg-white p-1 text-zinc-900 hover:border-zinc-900 disabled:opacity-50"
                        >
                          {isActive ? (
                            <Pause className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Play className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 text-xs text-zinc-600">Loading specialist agent roster...</p>
      )}

      {/* Filter Bar for Governance Inbox */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setFeedFilter("all")}
            aria-pressed={feedFilter === "all"}
            className={`rounded-md border px-2.5 py-1 font-bold transition ${
              feedFilter === "all"
                ? "border-zinc-900 bg-zinc-900 text-white"
                : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
            }`}
          >
            All Activity ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setFeedFilter("awaiting_approval")}
            aria-pressed={feedFilter === "awaiting_approval"}
            className={`rounded-md border px-2.5 py-1 font-bold transition ${
              feedFilter === "awaiting_approval"
                ? "border-amber-900 bg-amber-100 text-amber-950"
                : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
            }`}
          >
            Approval Queue ({pendingCount})
          </button>
          {selectedAgentName && (
            <button
              type="button"
              onClick={() => setSelectedAgentName(null)}
              className="rounded-md border border-[#c83718] bg-[#fde6dc] px-2.5 py-1 font-bold text-[#9a2810]"
            >
              Agent: {selectedAgentName} ×
            </button>
          )}
        </div>
        <span className="font-mono text-[11px] text-zinc-600">
          Click any agent name to filter
        </span>
      </div>

      {/* Audit & Governance Feed */}
      <div className="mt-2.5 max-h-72 space-y-2 overflow-y-auto pr-1">
        {visibleLogs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-400 p-4 text-center text-xs text-zinc-600">
            {feedFilter === "awaiting_approval"
              ? "No pending approvals — all agent dispatches are clear."
              : "Speak or trigger an agent heartbeat to watch specialist agents log audited actions here."}
          </div>
        ) : (
          visibleLogs.slice(0, 14).map((log) => {
            const awaiting = log.status === "awaiting_approval";
            const rejected = log.status === "rejected";
            const busy = pendingLogId === log.id;
            return (
              <div
                key={log.id}
                className={`flex flex-col justify-between gap-2 rounded-xl border-[1.5px] px-3 py-2.5 sm:flex-row sm:items-center ${
                  awaiting
                    ? "border-amber-900 bg-amber-50"
                    : rejected
                    ? "border-red-900/40 bg-red-50/70"
                    : "border-zinc-900/25 bg-[#FFFDF8]"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        awaiting
                          ? "border-amber-900/40 bg-amber-200/70 text-amber-950"
                          : rejected
                          ? "border-red-900/40 bg-red-100 text-red-950"
                          : "border-emerald-900/30 bg-emerald-100 text-emerald-950"
                      }`}
                    >
                      {awaiting ? (
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      ) : rejected ? (
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      )}
                      {log.status.replace("_", " ")}
                    </span>
                    <span className="text-xs font-extrabold text-zinc-950">{log.agent_name}</span>
                    <span className="text-xs font-medium text-zinc-800">{log.action_title}</span>
                  </div>
                  {log.summary && (
                    <p className="mt-1 truncate text-xs text-zinc-600">{log.summary}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2 font-mono text-xs tabular-nums">
                  {log.amount_inr > 0 && (
                    <span className="font-bold text-zinc-950">{formatINR(log.amount_inr)}</span>
                  )}
                  <span className="inline-flex items-center gap-1 text-zinc-600">
                    <Zap className="h-3 w-3" aria-hidden="true" />
                    {log.latency_ms}ms
                  </span>
                  {awaiting ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onApprove(log.id)}
                        className="min-h-[28px] rounded-md border-[1.5px] border-zinc-900 bg-amber-300 px-2.5 py-1 font-sans text-xs font-bold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onReject(log.id)}
                        className="min-h-[28px] rounded-md border border-zinc-400 bg-white px-2 py-1 font-sans text-xs font-semibold text-zinc-800 transition hover:bg-red-100 hover:text-red-900 disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-zinc-600">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Logged
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
