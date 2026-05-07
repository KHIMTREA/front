"use client";

import { useEffect, useState } from "react";
import type { Stock, StockInput, MovementType } from "@/types/stock";
import type { Product } from "@/types/product";

type StockFormModalProps = {
  open: boolean;
  mode: "create" | "edit";
  initial?: Stock | null;
  products: Product[];
  onClose: () => void;
  onSubmit: (values: StockInput) => Promise<void>;
};

export function StockFormModal({
  open,
  mode,
  initial,
  products,
  onClose,
  onSubmit,
}: StockFormModalProps) {
  const [productId, setProductId] = useState("");
  const [movementType, setMovementType] = useState<MovementType>("IN");
  const [qty, setQty] = useState("1");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial && mode === "edit") {
      setProductId(
        String(
          initial.product && typeof initial.product === "object"
            ? (initial.product as any).id ?? (initial.product as any).uuid ?? (initial.product as any).uid
            : initial.product ?? ""
        )
      );
      setMovementType(initial.movementType ?? "IN");
      setQty(initial.qty?.toString() ?? "1");
    } else {
      setProductId("");
      setMovementType("IN");
      setQty("1");
    }
  }, [open, initial, mode]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const resolvedProduct = products.find(
        (product) =>
          String(product.id ?? (product as any).uuid ?? (product as any).uid) === productId
      );
      const qtyNumber = Number(qty);

      if (mode === "create") {
        if (!resolvedProduct) {
          setError("Please select a product.");
          return;
        }
      }

      if (!Number.isFinite(qtyNumber) || qtyNumber <= 0) {
        setError("Quantity must be a positive number.");
        return;
      }

      const values: StockInput = {
        productId:
          resolvedProduct?.id ??
          (resolvedProduct as any)?.uuid ??
          (resolvedProduct as any)?.uid ??
          (initial?.productId || ""),
        movementType,
        qty: qtyNumber,
      };

      await onSubmit(values);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const productOptions = products.map((product) => ({
    value: String(product.id ?? product.uuid ?? ""),
    label: product.name ?? "Unnamed product",
  }));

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
          {mode === "create" ? "New stock movement" : "Edit stock movement"}
        </h2>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </div>
          ) : null}

          <label className="space-y-2">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Product {mode === "edit" && <span className="text-xs text-zinc-500">(optional)</span>}
            </span>
            <select
              className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              required={mode === "create"}
            >
              <option value="">Select product</option>
              {productOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-2">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Movement Type</span>
              <select
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as MovementType)}
                className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="IN">IN (Stock In)</option>
                <option value="OUT">OUT (Stock Out)</option>
                <option value="ADJUSTMENT">ADJUSTMENT</option>
              </select>
            </label>

            <label className="space-y-2">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Quantity</span>
              <input
                type="number"
                min="1"
                step="1"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                required
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving…" : mode === "create" ? "Create movement" : "Update movement"}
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
