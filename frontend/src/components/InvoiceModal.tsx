"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Printer, X } from "lucide-react";
import type { GstInvoice } from "@/lib/types";
import { formatINR } from "@/lib/api";

interface InvoiceModalProps {
  invoice: GstInvoice | null;
  onClose: () => void;
}

export function InvoiceModal({ invoice, onClose }: InvoiceModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [copied, setCopied] = useState(false);

  // Open / close via native showModal() and reset returnValue cleanly
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (invoice && !dlg.open) {
      dlg.showModal();
    } else if (!invoice && dlg.open) {
      dlg.close();
    }
  }, [invoice]);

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

  const copyWhatsAppBill = async () => {
    if (!invoice) return;
    const text =
      `*${invoice.shop_name}* — GST Bill #${invoice.invoice_number}\n` +
      `Customer: ${invoice.customer_name}\n` +
      `Items: ${invoice.item_description} (HSN ${invoice.hsn_code})\n` +
      `Taxable: ${formatINR(invoice.taxable_value)} | CGST+SGST (${invoice.gst_rate}%): ${formatINR(invoice.cgst + invoice.sgst)}\n` +
      `*Total: ${formatINR(invoice.total_amount)}* | Due: ${formatINR(invoice.due_amount)}\n` +
      `Pay via UPI: ${invoice.upi_uri}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <dialog
      id="invoice-dialog"
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="invoice-title"
      className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#121420] p-0 text-zinc-100 shadow-2xl"
    >
      {invoice && (
        <div id="invoice-printable" className="p-6">
          <div className="flex items-start justify-between border-b border-white/10 pb-4">
            <div>
              <h1 id="invoice-title" className="text-lg font-bold text-white">
                {invoice.shop_name}
              </h1>
              <p className="font-mono text-xs text-zinc-400">
                Invoice #{invoice.invoice_number} • GSTIN: {invoice.shop_gstin}
              </p>
            </div>
            <form method="dialog" className="no-print">
              <button
                type="submit"
                autoFocus
                aria-label="Close invoice dialog"
                className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-zinc-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-zinc-400">Billed To</span>
              <span className="font-semibold text-white">{invoice.customer_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Items (HSN {invoice.hsn_code})</span>
              <span className="text-zinc-200">{invoice.item_description}</span>
            </div>
            <div className="border-t border-white/10 pt-3 font-mono text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-zinc-400">Taxable Value</span>
                <span>{formatINR(invoice.taxable_value)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">CGST ({invoice.gst_rate / 2}%)</span>
                <span>₹{invoice.cgst.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">SGST ({invoice.gst_rate / 2}%)</span>
                <span>₹{invoice.sgst.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-base font-bold text-white">
                <span>Grand Total</span>
                <span>{formatINR(invoice.total_amount)}</span>
              </div>
              <div className="flex justify-between text-emerald-300">
                <span>Paid ({invoice.payment_mode.toUpperCase()})</span>
                <span>{formatINR(invoice.paid_amount)}</span>
              </div>
              {invoice.due_amount > 0 && (
                <div className="flex justify-between text-amber-300">
                  <span>Balance Due</span>
                  <span>{formatINR(invoice.due_amount)}</span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-black/35 p-3 font-mono text-xs text-zinc-300 break-all">
              UPI VPA: {invoice.shop_upi}
            </div>
          </div>

          <div className="no-print mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-orange-500"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={copyWhatsAppBill}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/15"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? "Copied!" : "Copy WhatsApp Bill"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
