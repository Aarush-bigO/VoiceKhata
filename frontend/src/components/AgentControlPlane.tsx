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
      className="rounded-2xl border border-white/10 bg-[#11131d]/95 p-4 md:p-5"
    >
      {/* Header & Goal Alignment Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-orange-500/30 bg-orange-500/15 text-orange-300">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              AI Business Team — Paperclip Control Plane
            </h2>
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
              <Target className="h-3.5 w-3.5 text-orange-300" aria-hidden="true" />
              <span>Goal: {companyGoal}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-emerald-200">
            {activeAgentsCount}/{roster.length || 5} ACTIVE
          </span>
          {pendingCount > 0 && (
            <span className="rounded-md border border-amber-500/40 bg-amber-500/20 px-2.5 py-1 text-amber-200">
              {pendingCount} AWAITING APPROVAL
            </span>
          )}
        </div>
      </div>

      {/* Org Hierarchy & Interactive Agent Lifecycle Strip */}
      {roster.length > 0 ? (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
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
                className={`flex flex-col justify-between rounded-xl border p-3 transition ${
                  isSelected
                    ? "border-orange-400/70 bg-orange-500/[0.08]"
                    : isCapped
                    ? "border-red-500/45 bg-red-500/[0.06]"
                    : isPaused
                    ? "border-zinc-700 bg-black/55 opacity-85"
                    : "border-white/10 bg-black/40"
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
                      className="min-w-0 text-left hover:text-orange-300"
                    >
                      <span className="block truncate text-xs font-semibold text-zinc-100">
                        {agent.name}
                      </span>
                    </button>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                        isActive
                          ? "bg-emerald-500/15 text-emerald-300"
                          : isCapped
                          ? "bg-red-500/20 text-red-200"
                          : "bg-amber-500/20 text-amber-200"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          isActive
                            ? "bg-emerald-400"
                            : isCapped
                            ? "bg-red-400"
                            : "bg-amber-400"
                        }`}
                      />
                      {isCapped ? "CAPPED" : agent.status}
                    </span>
                  </div>

                  <p className="mt-0.5 truncate text-xs text-zinc-400">{agent.role}</p>

                  {agent.reports_to && (
                    <p className="mt-1 flex items-center gap-1 truncate font-mono text-[10px] text-zinc-400">
                      <GitBranch className="h-3 w-3 shrink-0 text-zinc-500" aria-hidden="true" />
                      <span>Reports to: {agent.reports_to}</span>
                    </p>
                  )}

                  {/* Budget / Quota Utilization Meter */}
                  <div className="mt-2.5">
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-zinc-400">
                      <span>{agent.budget_cap}</span>
                      <span>
                        {used}/{cap} runs
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${agent.name} budget utilization`}
                      aria-valuenow={used}
                      aria-valuemin={0}
                      aria-valuemax={cap}
                      className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"
                    >
                      <div
                        className={`h-full rounded-full transition-all ${
                          pct >= 95
                            ? "bg-red-400"
                            : pct >= 75
                            ? "bg-amber-400"
                            : "bg-emerald-400"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Telemetry & Heartbeat / Lifecycle Controls */}
                <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-white/10 pt-2">
                  <span className="font-mono text-[10px] text-zinc-400">
                    {agent.runs_count ?? 0} logs • {agent.avg_latency_ms ?? 10}ms
                  </span>
                  <div className="flex items-center gap-1">
                    {isCapped ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onResetAgentBudget(agent.slug, cap)}
                        aria-label={`Raise and reset budget for ${agent.name}`}
                        className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-red-400/40 bg-red-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-100 hover:bg-red-500/25 disabled:opacity-50"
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
                          className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-orange-400/35 bg-orange-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-orange-200 hover:bg-orange-500/25 disabled:cursor-not-allowed disabled:opacity-45"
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
                          className="inline-flex min-h-[26px] items-center justify-center rounded-md border border-white/15 bg-white/5 p-1 text-zinc-200 hover:bg-white/15 disabled:opacity-50"
                        >
                          {isActive ? (
                            <Pause className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Play className="h-3 w-3 text-emerald-300" aria-hidden="true" />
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
        <p className="mt-3 text-xs text-zinc-400">Loading specialist agent roster...</p>
      )}

      {/* Filter Bar for Governance Inbox & Telemetry Feed */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setFeedFilter("all")}
            aria-pressed={feedFilter === "all"}
            className={`rounded-lg px-2.5 py-1 font-medium transition ${
              feedFilter === "all"
                ? "bg-white/15 text-white"
                : "text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
            }`}
          >
            All Activity ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setFeedFilter("awaiting_approval")}
            aria-pressed={feedFilter === "awaiting_approval"}
            className={`rounded-lg px-2.5 py-1 font-medium transition ${
              feedFilter === "awaiting_approval"
                ? "bg-amber-500/25 text-amber-200"
                : "text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
            }`}
          >
            Approval Queue ({pendingCount})
          </button>
          {selectedAgentName && (
            <button
              type="button"
              onClick={() => setSelectedAgentName(null)}
              className="rounded-lg border border-orange-400/40 bg-orange-500/15 px-2.5 py-1 text-orange-200 hover:bg-orange-500/25"
            >
              Agent: {selectedAgentName} ×
            </button>
          )}
        </div>
        <span className="font-mono text-[11px] text-zinc-400">
          Click any agent card to filter its audit trail
        </span>
      </div>

      {/* Audit & Governance Feed */}
      <div className="mt-2.5 max-h-60 space-y-2 overflow-y-auto pr-1">
        {visibleLogs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-400">
            {feedFilter === "awaiting_approval"
              ? "No pending approvals — all agent dispatches are clear."
              : "Speak or trigger an agent heartbeat to watch specialist agents log audited actions here."}
          </div>
        ) : (
          visibleLogs.slice(0, 12).map((log) => {
            const awaiting = log.status === "awaiting_approval";
            const rejected = log.status === "rejected";
            const busy = pendingLogId === log.id;
            return (
              <div
                key={log.id}
                className={`flex flex-col justify-between gap-2 rounded-xl border px-3 py-2.5 sm:flex-row sm:items-center ${
                  awaiting
                    ? "border-amber-500/45 bg-amber-500/[0.07]"
                    : rejected
                    ? "border-red-500/25 bg-red-500/[0.04]"
                    : "border-white/10 bg-black/35"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] uppercase ${
                        awaiting
                          ? "bg-amber-500/20 text-amber-200"
                          : rejected
                          ? "bg-red-500/20 text-red-200"
                          : "bg-emerald-500/15 text-emerald-200"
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
                    <span className="text-xs font-semibold text-white">{log.agent_name}</span>
                    <span className="text-xs text-zinc-200">{log.action_title}</span>
                  </div>
                  {log.summary && (
                    <p className="mt-1 truncate text-xs text-zinc-400">{log.summary}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2 font-mono text-xs">
                  {log.amount_inr > 0 && (
                    <span className="text-zinc-200">{formatINR(log.amount_inr)}</span>
                  )}
                  <span className="inline-flex items-center gap-1 text-zinc-400">
                    <Zap className="h-3 w-3" aria-hidden="true" />
                    {log.latency_ms}ms
                  </span>
                  {awaiting ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onApprove(log.id)}
                        className="min-h-[30px] rounded-lg bg-amber-400 px-2.5 py-1 font-sans text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onReject(log.id)}
                        className="min-h-[30px] rounded-lg border border-white/15 bg-white/5 px-2 py-1 font-sans text-xs text-zinc-300 transition hover:bg-red-500/20 hover:text-red-200 disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-zinc-400">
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
