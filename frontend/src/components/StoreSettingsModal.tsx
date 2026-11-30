"use client";

import React, { useEffect, useRef, useState } from "react";
import { Save, Store, X } from "lucide-react";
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

  // Open / close via native showModal()
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  // Progressive enhancement fallback for browsers lacking HTMLDialogElement.closedBy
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
        if (!cancelled) setError("Could not load shop settings from backend.");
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
      setError("Failed to save shop settings.");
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
      className="w-full max-w-md rounded-2xl border border-white/15 bg-[#121420] p-0 text-zinc-100 shadow-2xl"
    >
      <div className="p-6">
        <div className="flex items-start justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600/20 text-orange-300"
            >
              <Store className="h-4 w-4" />
            </span>
            <div>
              <h1 id="settings-title" className="text-base font-bold text-white">
                Shop &amp; UPI Settings
              </h1>
              <p className="text-xs text-zinc-400">
                Used dynamically for GST invoices and UPI payment links
              </p>
            </div>
          </div>
          <form method="dialog">
            <button
              type="submit"
              autoFocus
              aria-label="Close shop settings dialog"
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-zinc-300 hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="settings-shop-name" className="mb-1 block text-xs font-semibold text-zinc-300">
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
              placeholder="Sharma Kirana & General Store"
              className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-sm text-white placeholder:text-zinc-500 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="settings-upi-vpa" className="mb-1 block text-xs font-semibold text-zinc-300">
              Merchant UPI ID (VPA)
            </label>
            <input
              id="settings-upi-vpa"
              type="text"
              required
              maxLength={80}
              disabled={loading || saving}
              value={form.upi_vpa}
              onChange={(e) => setForm((f) => ({ ...f, upi_vpa: e.target.value }))}
              placeholder="sharmakirana@okaxis"
              className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm text-white placeholder:text-zinc-500 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="settings-gstin" className="mb-1 block text-xs font-semibold text-zinc-300">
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
              className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm uppercase text-white placeholder:text-zinc-500 disabled:opacity-60"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-500 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
