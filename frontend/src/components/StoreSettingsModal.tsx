"use client";

import React, { useEffect, useRef, useState } from "react";
import { Save, X } from "lucide-react";
import type { StoreSettings } from "@/lib/types";
import { fetchSettings, updateSettings } from "@/lib/api";

interface StoreSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (settings: StoreSettings) => void | Promise<void>;
}

export function StoreSettingsModal({ open, onClose, onSaved }: StoreSettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [form, setForm] = useState<StoreSettings>({
    shop_name: "",
    upi_vpa: "",
    gstin: "",
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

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

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchSettings()
      .then((data) => {
        if (!cancelled) {
          setForm({
            shop_name: data.shop_name || "",
            upi_vpa: data.upi_vpa || "",
            gstin: data.gstin || "",
          });
        }
      })
      .catch(() => {
        if (!cancelled) setError("Could not load settings.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed: StoreSettings = {
      shop_name: form.shop_name.trim(),
      upi_vpa: form.upi_vpa.trim(),
      gstin: form.gstin.trim().toUpperCase(),
    };
    if (!trimmed.shop_name || !trimmed.upi_vpa) {
      setError("Shop Name and UPI ID are required.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const saved = await updateSettings(trimmed);
      await onSaved({
        shop_name: saved.shop_name,
        upi_vpa: saved.upi_vpa,
        gstin: saved.gstin,
      });
      dialogRef.current?.close();
    } catch {
      setError("Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      id="store-settings-dialog"
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="settings-title"
      className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0e0e12] p-0 text-zinc-100 shadow-2xl"
    >
      <div className="p-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h1 id="settings-title" className="text-xs font-light uppercase tracking-[0.25em] text-white">
            Store &amp; UPI Settings
          </h1>
          <form method="dialog">
            <button
              type="submit"
              autoFocus
              aria-label="Close shop settings dialog"
              className="rounded-full border border-white/15 p-1.5 text-zinc-400 hover:border-white hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-xs text-[#d6c3a5]"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="settings-shop-name" className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-zinc-400">
              Shop Name
            </label>
            <input
              id="settings-shop-name"
              type="text"
              required
              maxLength={120}
              disabled={loading || saving}
              value={form.shop_name}
              onChange={(e) => setForm((f) => ({ ...f, shop_name: e.target.value }))}
              placeholder="Sunita Kirana & Textiles"
              className="w-full border-b border-white/20 bg-transparent px-1 py-2 text-sm font-light text-white placeholder:text-zinc-600 focus:border-[#d6c3a5] focus:outline-none disabled:opacity-50"
            />
          </div>

          <div>
            <label htmlFor="settings-upi-vpa" className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-zinc-400">
              Merchant UPI VPA
            </label>
            <input
              id="settings-upi-vpa"
              type="text"
              required
              maxLength={80}
              disabled={loading || saving}
              value={form.upi_vpa}
              onChange={(e) => setForm((f) => ({ ...f, upi_vpa: e.target.value }))}
              placeholder="voicekhata@upi"
              className="w-full border-b border-white/20 bg-transparent px-1 py-2 font-mono text-sm text-white placeholder:text-zinc-600 focus:border-[#d6c3a5] focus:outline-none disabled:opacity-50"
            />
          </div>

          <div>
            <label htmlFor="settings-gstin" className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-zinc-400">
              GSTIN (Optional)
            </label>
            <input
              id="settings-gstin"
              type="text"
              maxLength={20}
              disabled={loading || saving}
              value={form.gstin}
              onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value }))}
              placeholder="27AABCS1429B1Z5"
              className="w-full border-b border-white/20 bg-transparent px-1 py-2 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-[#d6c3a5] focus:outline-none disabled:opacity-50"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="ghost-pill px-4 py-2 text-[11px] uppercase tracking-[0.18em]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-[11px] font-medium uppercase tracking-[0.18em] text-black hover:bg-[#d6c3a5] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
