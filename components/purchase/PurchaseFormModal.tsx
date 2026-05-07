"use client";

import { useEffect, useMemo, useState } from "react";
import type { Purchase, PurchaseInput } from "@/types/purchase";
import type { Product } from "@/types/product";
import type { Supplier } from "@/types/supplier";

type PurchaseFormModalProps = {
  open: boolean;
  mode: "create" | "edit";
  initial?: Purchase | null;
  suppliers: Supplier[];
  products: Product[];
  onClose: () => void;
  onSubmit: (values: PurchaseInput) => Promise<void>;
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

export function PurchaseFormModal({
  open,
  mode,
  initial,
  suppliers,
  products,
  onClose,
  onSubmit,
}: PurchaseFormModalProps) {
  const [supplierId, setSupplierId] = useState<number | "">("");
  const [productId, setProductId] = useState<number | "">("");
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState(0);
  const [orderDate, setOrderDate] = useState("");
  const [status, setStatus] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalAmount = useMemo(() => {
    return Number((qty * price).toFixed(2));
  }, [qty, price]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial && mode === "edit") {
      setSupplierId(
        typeof initial.supplier === "number"
          ? initial.supplier
          : initial.supplier?.id ?? initial.supplierId ?? ""
      );
      setProductId(
        typeof initial.product === "number"
          ? initial.product
          : initial.product?.id ?? initial.productId ?? ""
      );
      setQty(initial.qty ?? 1);
      setPrice(initial.price ?? 0);
      setOrderDate(initial.orderDate ?? "");
      setStatus(initial.status ?? true);
    } else {
      setSupplierId("");
      setProductId("");
      setQty(1);
      setPrice(0);
      setOrderDate(toLocalDateTimeInput(new Date()));
      setStatus(true);
    }
  }, [open, initial, mode]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const values: PurchaseInput = {
        supplierId: typeof supplierId === "number" ? supplierId : 0,
        productId: typeof productId === "number" ? productId : 0,
        qty,
        price,
        totalAmount,
        orderDate: ensureLocalDateTime(
          mode === "create" ? toLocalDateTimeInput(new Date()) : orderDate.trim()
        ),
      };

      if (status !== undefined) values.status = status;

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
      <div className="relative z-10 w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          {mode === "create" ? "New purchase order" : "Edit purchase order"}
        </h2>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Supplier *
              </span>
              <select
                required
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value ? parseInt(e.target.value) : "")}
              >
                <option value="">Select supplier</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Product *
              </span>
              <select
                required
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                value={productId}
                onChange={(e) => setProductId(e.target.value ? parseInt(e.target.value) : "")}
              >
                <option value="">Select product</option>
                {products.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Qty *</span>
              <input
                required
                type="number"
                min="1"
                value={qty}
                onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Price *</span>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={price}
                onChange={(e) => setPrice(parseFloat(e.target.value) || 0)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Total
              </span>
              <input
                readOnly
                value={`$${totalAmount.toFixed(2)}`}
                className="rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-zinc-900 outline-none dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </label>
          </div>

          {mode === "edit" && (
            <div className="grid grid-cols-1 gap-4">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  Order Date *
                </span>
                <input
                  required
                  type="datetime-local"
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Status</span>
              <select
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                value={status ? "active" : "inactive"}
                onChange={(e) => setStatus(e.target.value === "active")}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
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
              {saving ? "Saving…" : mode === "create" ? "Create" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
