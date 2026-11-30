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

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (invoice && !dlg.open) {
      dlg.showModal();
    } else if (!invoice && dlg.open) {
      dlg.close();
    }
  }, [invoice]);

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
      className="w-full max-w-lg rounded-2xl border-2 border-zinc-900 bg-[#FFFDF8] p-0 text-zinc-900 shadow-[6px_6px_0_#18181B]"
    >
      {invoice && (
        <div id="invoice-printable" className="p-6">
          <div className="flex items-start justify-between border-b-2 border-zinc-900 pb-4">
            <div>
              <h1 id="invoice-title" className="text-lg font-extrabold text-zinc-950">
                {invoice.shop_name}
              </h1>
              <p className="font-mono text-xs text-zinc-600">
                Invoice #{invoice.invoice_number} • GSTIN: {invoice.shop_gstin}
              </p>
            </div>
            <form method="dialog" className="no-print">
              <button
                type="submit"
                autoFocus
                aria-label="Close invoice dialog"
                className="rounded-lg border border-zinc-900 bg-white p-1.5 text-zinc-900 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-zinc-600">Billed To</span>
              <span className="font-bold text-zinc-950">{invoice.customer_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600">Items (HSN {invoice.hsn_code})</span>
              <span className="font-medium text-zinc-900">{invoice.item_description}</span>
            </div>
            <div className="space-y-1.5 border-t border-dashed border-zinc-400 pt-3 font-mono text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-zinc-600">Taxable Value</span>
                <span>{formatINR(invoice.taxable_value)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">CGST ({invoice.gst_rate / 2}%)</span>
                <span>₹{invoice.cgst.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">SGST ({invoice.gst_rate / 2}%)</span>
                <span>₹{invoice.sgst.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-zinc-900 pt-2 text-base font-extrabold text-zinc-950">
                <span>Grand Total</span>
                <span>{formatINR(invoice.total_amount)}</span>
              </div>
              <div className="flex justify-between font-bold text-emerald-800">
                <span>Paid ({invoice.payment_mode.toUpperCase()})</span>
                <span>{formatINR(invoice.paid_amount)}</span>
              </div>
              {invoice.due_amount > 0 && (
                <div className="flex justify-between font-bold text-[#c83718]">
                  <span>Balance Due</span>
                  <span>{formatINR(invoice.due_amount)}</span>
                </div>
              )}
            </div>

            <div className="break-all rounded-xl border border-zinc-900/30 bg-[#EFE8DA] p-3 font-mono text-xs text-zinc-900">
              UPI VPA: {invoice.shop_upi}
            </div>
          </div>

          <div className="no-print mt-5 flex flex-wrap items-center gap-2 border-t border-zinc-900/15 pt-4">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-zinc-900 bg-[#c83718] px-3 py-2 text-xs font-bold text-white shadow-[2px_2px_0_#18181B] hover:bg-[#b02f14]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={copyWhatsAppBill}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-zinc-900 bg-white px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? "Copied!" : "Copy WhatsApp Bill"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
