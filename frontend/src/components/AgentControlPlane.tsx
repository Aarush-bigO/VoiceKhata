"use client";

import React, { useMemo, useState } from "react";
import { Activity, Pause, Play, RotateCcw } from "lucide-react";
import type { AgentsResponse } from "@/lib/types";
import { formatINR } from "@/lib/api";
import { ConcurrentRuntimePanel } from "@/components/ConcurrentRuntimePanel";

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

  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");
  const [selectedAgentName, setSelectedAgentName] = useState<string | null>(null);

  const pendingCount = useMemo(
    () => logs.filter((l) => l.status === "awaiting_approval").length,
    [logs]
  );

  const visibleLogs = useMemo(() => {
    return logs.filter((l) => {
      if (feedFilter === "awaiting_approval" && l.status !== "awaiting_approval") return false;
      if (selectedAgentName && l.agent_name !== selectedAgentName) return false;
      return true;
    });
  }, [feedFilter, logs, selectedAgentName]);

  return (
    <section aria-label="AI Agents Control Plane" className="space-y-4">
      {/* Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <span className="text-[11px] font-light uppercase tracking-[0.25em] text-zinc-400">
          Paperclip Control Plane
        </span>
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
          <button
            type="button"
            onClick={() => setFeedFilter("all")}
            aria-pressed={feedFilter === "all"}
            className={feedFilter === "all" ? "text-white" : "text-zinc-500 hover:text-zinc-300"}
          >
            All ({logs.length})
          </button>
          <span className="text-zinc-700">/</span>
          <button
            type="button"
            onClick={() => setFeedFilter("awaiting_approval")}
            aria-pressed={feedFilter === "awaiting_approval"}
            className={
              feedFilter === "awaiting_approval"
                ? "text-[#d6c3a5]"
                : "text-zinc-500 hover:text-zinc-300"
            }
          >
            Approvals ({pendingCount})
          </button>
          {selectedAgentName && (
            <>
              <span className="text-zinc-700">/</span>
              <button
                type="button"
                onClick={() => setSelectedAgentName(null)}
                className="text-[#d6c3a5]"
              >
                {selectedAgentName} ×
              </button>
            </>
          )}
        </div>
      </div>

      {/* Clean 5-Agent Atelier Grid */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {roster.map((agent) => {
          const isActive = agent.status === "active";
          const isCapped = agent.status === "budget_exceeded";
          const busy = busyAgentSlug === agent.slug;
          const cap = Math.max(1, agent.monthly_budget_units || 100);
          const used = Math.max(0, agent.units_used || 0);
          const pct = Math.min(100, Math.round((used / cap) * 100));
          const isSelected = selectedAgentName === agent.name;

          return (
            <div
              key={agent.slug || agent.name}
              className={`rounded-2xl border p-3.5 transition ${
                isSelected
                  ? "border-[#d6c3a5] bg-white/[0.04]"
                  : "border-white/10 bg-white/[0.02]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedAgentName((cur) => (cur === agent.name ? null : agent.name))
                  }
                  className="truncate text-xs font-normal tracking-wide text-white hover:text-[#d6c3a5]"
                >
                  {agent.name}
                </button>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">
                  {isCapped ? "CAPPED" : agent.status}
                </span>
              </div>

              <div className="mt-2 h-[2px] w-full overflow-hidden bg-white/10">
                <div className="h-full bg-[#d6c3a5]" style={{ width: `${pct}%` }} />
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 font-mono text-[10px] text-zinc-500">
                <span className="tabular-nums">
                  {used}/{cap} · {agent.avg_latency_ms ?? 10}ms
                </span>
                <div className="flex items-center gap-1.5">
                  {isCapped ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onResetAgentBudget(agent.slug, cap)}
                      className="ghost-pill inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] uppercase tracking-[0.14em]"
                    >
                      <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                      Reset
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={busy || !isActive}
                        onClick={() => onTriggerHeartbeat(agent.slug)}
                        aria-label={`Run heartbeat for ${agent.name}`}
                        className="ghost-pill inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] uppercase tracking-[0.14em] disabled:opacity-35"
                      >
                        <Activity className="h-2.5 w-2.5 text-[#d6c3a5]" aria-hidden="true" />
                        Beat
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onToggleAgent(agent.slug, isActive ? "paused" : "active")}
                        aria-label={`${isActive ? "Pause" : "Resume"} ${agent.name}`}
                        className="rounded-full border border-white/15 p-1 text-zinc-300 hover:border-white disabled:opacity-40"
                      >
                        {isActive ? (
                          <Pause className="h-2.5 w-2.5" aria-hidden="true" />
                        ) : (
                          <Play className="h-2.5 w-2.5 text-[#d6c3a5]" aria-hidden="true" />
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

      {/* Audit & Approval Feed */}
      <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
        {visibleLogs.length === 0 ? (
          <div className="p-8 text-center text-[11px] uppercase tracking-[0.2em] text-zinc-500">
            No Pending Logs
          </div>
        ) : (
          visibleLogs.slice(0, 10).map((log) => {
            const awaiting = log.status === "awaiting_approval";
            const busy = pendingLogId === log.id;
            return (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#d6c3a5]">
                      {log.agent_name}
                    </span>
                    <span className="truncate text-xs font-light text-zinc-200">
                      {log.action_title}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                  {log.amount_inr > 0 && (
                    <span className="text-zinc-300 tabular-nums">{formatINR(log.amount_inr)}</span>
                  )}
                  {awaiting ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onApprove(log.id)}
                        className="rounded-full bg-white px-3 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-black hover:bg-[#d6c3a5] disabled:opacity-40"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onReject(log.id)}
                        className="ghost-pill px-2.5 py-0.5 text-[10px] uppercase tracking-[0.16em] disabled:opacity-40"
                      >
                        Dismiss
                      </button>
                    </>
                  ) : (
                    <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      {log.status}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Embedded Concurrent 4-Loop Computer-Use Agent Runtime */}
      <ConcurrentRuntimePanel />
    </section>
  );
}
