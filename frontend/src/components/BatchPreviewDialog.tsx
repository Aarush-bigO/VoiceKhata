"use client";

import React, { useEffect, useRef } from "react";
import { Check, Trash2, X } from "lucide-react";
import type { ParsedVoiceEntities } from "@/lib/types";
import { formatINR } from "@/lib/api";

interface BatchPreviewDialogProps {
  items: ParsedVoiceEntities[] | null;
  title?: string;
  onRemoveItem: (index: number) => void;
  onSaveAll: (items: ParsedVoiceEntities[]) => void;
  onClose: () => void;
  saving?: boolean;
}

export function BatchPreviewDialog({
  items,
  title = "Confirm Batch Entries",
  onRemoveItem,
  onSaveAll,
  onClose,
  saving = false,
}: BatchPreviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (items && items.length > 0 && !dlg.open) {
      dlg.showModal();
    } else if ((!items || items.length === 0) && dlg.open) {
      dlg.close();
    }
  }, [items]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const handleClose = () => {
      dlg.returnValue = "";
      onClose();
    };
    dlg.addEventListener("close", handleClose);
    return () => dlg.removeEventListener("close", handleClose);
  }, [onClose]);

  const total = (items || []).reduce((acc, it) => acc + Number(it.total_amount || 0), 0);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="batch-dialog-title"
      className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#121420] p-6 text-zinc-100 shadow-2xl"
    >
      <div className="flex items-start justify-between border-b border-white/10 pb-3">
        <div>
          <h1 id="batch-dialog-title" className="text-base font-bold text-white">
            {title}
          </h1>
          <p className="text-xs text-zinc-400">
            Review parsed lines before saving ({items?.length || 0} entries • Total {formatINR(total)})
          </p>
        </div>
        <form method="dialog">
          <button
            type="submit"
            aria-label="Close batch confirmation"
            className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-zinc-300 hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>

      <ul className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
        {(items || []).map((item, idx) => (
          <li
            key={idx}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/40 p-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-xs uppercase text-orange-300">
                  {item.type}
                </span>
                <span className="truncate text-sm font-semibold text-white">
                  {item.customer_name || "Customer"}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-zinc-400">
                {item.item_description} • HSN {item.hsn_code} ({item.gst_rate ?? 5}%)
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono text-sm font-bold text-emerald-300">
                {formatINR(Number(item.total_amount || 0))}
              </span>
              <button
                type="button"
                onClick={() => onRemoveItem(idx)}
                aria-label={`Remove ${item.customer_name || "item"}`}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/15 hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex items-center justify-end gap-2 border-t border-white/10 pt-4">
        <form method="dialog">
          <button
            type="submit"
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            Cancel
          </button>
        </form>
        <button
          type="button"
          disabled={saving || !items || items.length === 0}
          onClick={() => items && onSaveAll(items)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-600 disabled:opacity-40"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          {saving ? "Saving..." : `Save All (${items?.length || 0})`}
        </button>
      </div>
    </dialog>
  );
}
