"use client";

import { useEffect, useMemo, useState } from "react";
import type { Customer } from "@/types/customer";
import type { Supplier } from "@/types/supplier";
import type { Transaction, TransactionInput } from "@/types/transaction";

type TransactionFormModalProps = {
  open: boolean;
  mode: "create" | "edit";
  initial?: Transaction | null;
  customers: Customer[];
  suppliers: Supplier[];
  onClose: () => void;
  onSubmit: (values: TransactionInput) => Promise<void>;
};

const TRANSACTION_TYPES = ["SALE", "PURCHASE", "RETURN", "ADJUSTMENT"];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function toLocalDateTimeInput(value: Date): string {
  return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(
    value.getDate()
  )}T${pad2(value.getHours())}:${pad2(value.getMinutes())}`;
}

function ensureLocalDateTime(value: string): string {
  return value.length === 16 ? `${value}:00` : value;
}

function entityKey(entity: { id?: number; uuid?: string }): string {
  return String(entity.id ?? entity.uuid ?? "");
}

function resolveRelationId(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "number" || typeof value === "string") return String(value);
  if (typeof value === "object") {
    const obj = value as { id?: unknown; uuid?: unknown };
    return String(obj.id ?? obj.uuid ?? "");
  }
  return "";
}

export function TransactionFormModal({
  open,
  mode,
  initial,
  customers,
  suppliers,
  onClose,
  onSubmit,
}: TransactionFormModalProps) {
  const [transactionCode, setTransactionCode] = useState("");
  const [type, setType] = useState("SALE");
  const [customerId, setCustomerId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [date, setDate] = useState(() => toLocalDateTimeInput(new Date()));
  const [discountAmount, setDiscountAmount] = useState("0.00");
  const [tax, setTax] = useState("0.00");
  const [status, setStatus] = useState(true);
  const [totalAmount, setTotalAmount] = useState("0.00");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (initial && mode === "edit") {
      setTransactionCode(initial.transactionCode ?? "");
      setType(initial.type || "SALE");
      setCustomerId(
        String(initial.customerId ?? resolveRelationId(initial.customer) ?? "")
      );
      setSupplierId(
        String(initial.supplierId ?? resolveRelationId(initial.supplier) ?? "")
      );
      setDate(
        initial.date
          ? toLocalDateTimeInput(new Date(initial.date))
          : toLocalDateTimeInput(new Date())
      );
      setDiscountAmount(String(initial.discountAmount ?? 0));
      setTax(String(initial.tax ?? 0));
      setStatus(initial.status ?? true);
      setTotalAmount(String(initial.totalAmount ?? 0));
    } else {
      setTransactionCode("");
      setType("SALE");
      setCustomerId("");
      setSupplierId("");
      setDate(toLocalDateTimeInput(new Date()));
      setDiscountAmount("0.00");
      setTax("0.00");
      setStatus(true);
      setTotalAmount("0.00");
    }
  }, [open, initial, mode]);

  const customerOptions = useMemo(
    () =>
      customers.map((customer) => ({
        value: entityKey(customer),
        label: customer.name ?? "Unnamed customer",
      })),
    [customers]
  );

  const supplierOptions = useMemo(
    () =>
      suppliers.map((supplier) => ({
        value: entityKey(supplier),
        label: supplier.name ?? "Unnamed supplier",
      })),
    [suppliers]
  );

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const discountNumber = Number(discountAmount || 0);
      const taxNumber = Number(tax || 0);
      const totalNumber = Number(totalAmount);
      const selectedCustomer = customers.find((customer) => entityKey(customer) === customerId);
      const selectedSupplier = suppliers.find((supplier) => entityKey(supplier) === supplierId);

      if (!transactionCode.trim()) {
        setError("Transaction code is required.");
        return;
      }
      if (!type.trim()) {
        setError("Transaction type is required.");
        return;
      }
      if (!date) {
        setError("Transaction date is required.");
        return;
      }
      if (!Number.isFinite(discountNumber) || discountNumber < 0) {
        setError("Discount must be zero or greater.");
        return;
      }
      if (!Number.isFinite(taxNumber) || taxNumber < 0) {
        setError("Tax must be zero or greater.");
        return;
      }
      if (!Number.isFinite(totalNumber) || totalNumber < 0) {
        setError("Total amount must be zero or greater.");
        return;
      }
      if (type === "SALE" && !selectedCustomer) {
        setError("Please select a customer for sale transactions.");
        return;
      }
      if (type === "PURCHASE" && !selectedSupplier) {
        setError("Please select a supplier for purchase transactions.");
        return;
      }

      const values: TransactionInput = {
        transactionCode: transactionCode.trim(),
        customerId: selectedCustomer?.id ?? selectedCustomer?.uuid ?? null,
        supplierId: selectedSupplier?.id ?? selectedSupplier?.uuid ?? null,
        type: type.trim().toUpperCase(),
        date: ensureLocalDateTime(date),
        discountAmount: discountNumber,
        tax: taxNumber,
        status,
        totalAmount: totalNumber,
      };

      await onSubmit(values);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          {mode === "create" ? "New transaction" : "Edit transaction"}
        </h2>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Transaction Code *
              </span>
              <input
                value={transactionCode}
                onChange={(e) => setTransactionCode(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                required
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Type *
              </span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {TRANSACTION_TYPES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Customer
              </span>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                required={type === "SALE"}
              >
                <option value="">No customer</option>
                {customerOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Supplier
              </span>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                required={type === "PURCHASE"}
              >
                <option value="">No supplier</option>
                {supplierOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              Date *
            </span>
            <input
              type="datetime-local"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              required
            />
          </label>

          <div className="grid grid-cols-3 gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Discount
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Tax
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={tax}
                onChange={(e) => setTax(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Total *
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Status
              </span>
              <select
                value={status ? "true" : "false"}
                onChange={(e) => setStatus(e.target.value === "true")}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </label>
          </div>

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : mode === "create" ? "Create" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
