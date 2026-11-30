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
  title = "Confirm Entries",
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

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const outside = (e: PointerEvent) => {
        const r = dlg.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      const onDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) dlg.close();
      };
      dlg.addEventListener("pointerdown", onDown);
      dlg.addEventListener("pointerup", onUp);
      return () => {
        dlg.removeEventListener("close", handleClose);
        dlg.removeEventListener("pointerdown", onDown);
        dlg.removeEventListener("pointerup", onUp);
      };
    }

    return () => dlg.removeEventListener("close", handleClose);
  }, [onClose]);

  const total = (items || []).reduce((acc, it) => acc + Number(it.total_amount || 0), 0);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="batch-dialog-title"
      className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#0e0e12] p-6 text-zinc-100 shadow-2xl"
    >
      <div className="flex items-start justify-between border-b border-white/10 pb-3">
        <div>
          <h1 id="batch-dialog-title" className="text-sm font-light uppercase tracking-[0.2em] text-white">
            {title}
          </h1>
          <p className="mt-0.5 font-mono text-xs text-zinc-500">
            {items?.length || 0} entries • {formatINR(total)}
          </p>
        </div>
        <form method="dialog">
          <button
            type="submit"
            aria-label="Close batch confirmation"
            className="rounded-full border border-white/15 p-1.5 text-zinc-400 hover:border-white hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>

      <ul className="mt-4 max-h-72 divide-y divide-white/10 overflow-y-auto">
        {(items || []).map((item, idx) => (
          <li key={idx} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#d6c3a5]">
                  {item.type}
                </span>
                <span className="truncate text-sm font-light text-white">
                  {item.customer_name || "Customer"}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-zinc-500">
                {item.item_description} • HSN {item.hsn_code}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <span className="font-mono text-sm font-light text-white tabular-nums">
                {formatINR(Number(item.total_amount || 0))}
              </span>
              <button
                type="button"
                onClick={() => onRemoveItem(idx)}
                aria-label={`Remove ${item.customer_name || "item"}`}
                className="text-zinc-500 hover:text-white"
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
            className="ghost-pill px-4 py-2 text-[11px] uppercase tracking-[0.18em]"
          >
            Cancel
          </button>
        </form>
        <button
          type="button"
          disabled={saving || !items || items.length === 0}
          onClick={() => items && onSaveAll(items)}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] text-black hover:bg-[#d6c3a5] disabled:opacity-40"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          {saving ? "Saving..." : "Save All"}
        </button>
      </div>
    </dialog>
  );
}
