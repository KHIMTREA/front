"use client";

import { useEffect, useState } from "react";
import type { Payment, PaymentInput, PaymentMethod } from "@/types/payment";
import type { Sale } from "@/types/sale";

type PaymentFormModalProps = {
  open: boolean;
  mode: "create" | "edit";
  initial?: Payment | null;
  sales: Sale[];
  onClose: () => void;
  onSubmit: (values: PaymentInput) => Promise<void>;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function toLocalDateTimeInput(value: Date): string {
  return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}T${pad2(value.getHours())}:${pad2(value.getMinutes())}`;
}

function ensureLocalDateTime(value: string): string {
  return value.length === 16 ? `${value}:00` : value;
}

const PAYMENT_METHODS: PaymentMethod[] = ["CASH", "CARD", "TRANSFER", "OTHER"];

export function PaymentFormModal({
  open,
  mode,
  initial,
  sales,
  onClose,
  onSubmit,
}: PaymentFormModalProps) {
  const [saleId, setSaleId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [amount, setAmount] = useState("0.00");
  const [paymentDate, setPaymentDate] = useState(() => toLocalDateTimeInput(new Date()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (initial && mode === "edit") {
      setSaleId(String(initial.sale ?? initial.saleId ?? ""));
      setPaymentMethod(initial.paymentMethod ?? "CASH");
      setAmount(initial.amount?.toString() ?? "0.00");
      setPaymentDate(initial.paymentDate ? toLocalDateTimeInput(new Date(initial.paymentDate)) : toLocalDateTimeInput(new Date()));
    } else {
      setSaleId("");
      setPaymentMethod("CASH");
      setAmount("0.00");
      setPaymentDate(toLocalDateTimeInput(new Date()));
    }
  }, [open, initial, mode]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const selectedSale = sales.find((sale) => String(sale.id ?? sale.uuid) === saleId);
      const amountNumber = Number(amount);

      if (!selectedSale) {
        setError("Please select a sale.");
        return;
      }
      if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
        setError("Amount must be a positive number.");
        return;
      }
      if (!paymentDate) {
        setError("Payment date is required.");
        return;
      }

      const values: PaymentInput = {
        saleId: selectedSale.id ?? selectedSale.uuid ?? saleId,
        paymentMethod,
        amount: amountNumber,
        paymentDate: ensureLocalDateTime(paymentDate),
      };

      await onSubmit(values);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const saleOptions = sales.map((sale) => {
    const customerLabel =
      sale.customer && typeof sale.customer === "object" && "name" in sale.customer
        ? sale.customer.name
        : typeof sale.customer === "number"
        ? `Customer #${sale.customer}`
        : sale.customerId != null
        ? `Customer #${sale.customerId}`
        : sale.customer
        ? String(sale.customer)
        : "Unknown customer";

    return {
      value: String(sale.id ?? sale.uuid ?? ""),
      label: `#${sale.id ?? sale.uuid ?? "?"} — ${customerLabel}`,
    };
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          {mode === "create" ? "New payment" : "Edit payment"}
        </h2>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </div>
          ) : null}

          <label className="space-y-2">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Sale</span>
            <select
              className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              value={saleId}
              onChange={(e) => setSaleId(e.target.value)}
              required
            >
              <option value="">Select sale</option>
              {saleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-2">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Payment method</span>
              <select
                className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Amount</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                required
              />
            </label>
          </div>

          <label className="space-y-2">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Payment date</span>
            <input
              type="datetime-local"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              required
            />
          </label>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving…" : mode === "create" ? "Create payment" : "Update payment"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-300 bg-white px-5 py-3 text-sm font-semibold text-zinc-900 shadow-sm transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-900"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
