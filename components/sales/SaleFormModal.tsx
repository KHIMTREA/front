"use client";

import { useEffect, useMemo, useState } from "react";
import type { Sale, SaleInput, SaleStatus, PaymentMethod } from "@/types/sale";
import type { Customer } from "@/types/customer";
import type { Product } from "@/types/product";
import { listStocks } from "@/lib/stocks-api";

function productKey(product: Product): string {
  return String(product.id ?? product.uuid ?? product.uid ?? "");
}

function stockProductKey(row: any): string {
  const v =
    row?.productId ??
    row?.product_id ??
    row?.product?.id ??
    row?.product?.uuid ??
    row?.product?.uid ??
    "";
  return String(v);
}

function computeAvailableStockByProduct(items: unknown[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const raw of items) {
    const r = raw as any;
    const key = stockProductKey(r);
    if (!key) continue;
    const qty = typeof r.qty === "number" ? r.qty : Number(r.qty);
    if (!Number.isFinite(qty) || qty === 0) continue;
    const movement = String(r.movementType ?? r.movement_type ?? "").toUpperCase();
    const delta = movement === "OUT" ? -qty : qty; // IN + ADJUSTMENT treated as +qty (backend can send negative for adjustment)
    out[key] = (out[key] ?? 0) + delta;
  }
  return out;
}

type SaleFormModalProps = {
  open: boolean;
  mode: "create" | "edit";
  initial?: Sale | null;
  customers: Customer[];
  products: Product[];
  onClose: () => void;
  onSubmit: (values: SaleInput) => Promise<void>;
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

export function SaleFormModal({
  open,
  mode,
  initial,
  customers,
  products,
  onClose,
  onSubmit,
}: SaleFormModalProps) {
  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("1");
  const [orderDate, setOrderDate] = useState(() => toLocalDateTimeInput(new Date()));
  const [status, setStatus] = useState<SaleStatus>("UNPAID");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [stockLoading, setStockLoading] = useState(false);
  const [stockByProductKey, setStockByProductKey] = useState<Record<string, number>>({});

  const selectedProduct = products.find((p) => productKey(p) === String(productId));

  const availableProducts = useMemo(() => {
    // Only show in-stock products for CREATE. For EDIT, allow current selection to remain visible.
    if (mode !== "create") return products;

    return products.filter((p) => {
      const key = productKey(p);
      if (!key) return false;
      const active = p.status !== false; // default to active if missing
      const available = stockByProductKey[key] ?? 0;
      return active && available > 0;
    });
  }, [mode, products, stockByProductKey]);

  const availableForSelected = useMemo(() => {
    if (mode !== "create") return null;
    if (!selectedProduct) return null;
    const key = productKey(selectedProduct);
    if (!key) return null;
    return stockByProductKey[key] ?? 0;
  }, [mode, selectedProduct, stockByProductKey]);

  const productOptions = useMemo(() => {
    const src = mode === "create" ? availableProducts : products;
    return src.map((p) => ({
      value: productKey(p),
      label: p.name ?? "Unnamed product",
    }));
  }, [availableProducts, mode, products]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial && mode === "edit") {
      setCustomerId(String(initial.customer && typeof initial.customer === "object" ? initial.customer.id ?? initial.customer.uuid : initial.customer ?? ""));
      setProductId(String(initial.product && typeof initial.product === "object" ? initial.product.id ?? initial.product.uuid : initial.product ?? ""));
      setQty(initial.qty?.toString() ?? "1");
      setOrderDate(initial.orderDate ? toLocalDateTimeInput(new Date(initial.orderDate)) : toLocalDateTimeInput(new Date()));
      setStatus(initial.status ?? "UNPAID");
      setPaymentMethod(initial.status === "UNPAID" ? "" : (initial.paymentMethod ?? ""));
    } else {
      setCustomerId("");
      setProductId("");
      setQty("1");
      setOrderDate(toLocalDateTimeInput(new Date()));
      setStatus("UNPAID");
      setPaymentMethod("");
    }
  }, [open, initial, mode]);

  useEffect(() => {
    if (!open) return;
    if (mode !== "create") return;
    let cancelled = false;

    async function loadStockSnapshot() {
      setStockLoading(true);
      try {
        const res = await listStocks({ pageNumber: 0, pageSize: 50000 });
        const map = computeAvailableStockByProduct(res.items);
        if (!cancelled) setStockByProductKey(map);
      } catch (e) {
        // If stock endpoint fails, fall back to showing all products.
        if (!cancelled) setStockByProductKey({});
      } finally {
        if (!cancelled) setStockLoading(false);
      }
    }

    void loadStockSnapshot();
    return () => {
      cancelled = true;
    };
  }, [open, mode]);

  // Reset payment method to empty when status changes to UNPAID
  useEffect(() => {
    if (status === "UNPAID") {
      setPaymentMethod("");
    }
  }, [status]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const resolvedCustomer = customers.find((customer) => String(customer.id ?? customer.uuid) === customerId);
      const resolvedProduct = (mode === "create" ? availableProducts : products).find(
        (product) => productKey(product) === String(productId)
      );
      const qtyNumber = Number(qty);

      if (mode === "create") {
        if (!resolvedCustomer) {
          setError("Please select a customer.");
          return;
        }
        if (!resolvedProduct) {
          setError("Please select a product.");
          return;
        }
      }
      if (!Number.isFinite(qtyNumber) || qtyNumber <= 0) {
        setError("Quantity must be a positive number.");
        return;
      }
      if (mode === "create" && resolvedProduct) {
        const key = productKey(resolvedProduct);
        const available = key ? (stockByProductKey[key] ?? 0) : 0;
        if (available <= 0) {
          setError("This product is out of stock.");
          return;
        }
        if (qtyNumber > available) {
          setError(`Insufficient stock. Available: ${available}`);
          return;
        }
      }

      const values: SaleInput = {
        customerId: resolvedCustomer?.id ?? resolvedCustomer?.uuid ?? (initial?.customerId || ""),
        productId: resolvedProduct?.id ?? resolvedProduct?.uuid ?? (initial?.productId || ""),
        qty: qtyNumber,
        price: selectedProduct?.sellingPrice ?? initial?.price ?? 0,
        totalAmount: qtyNumber * (selectedProduct?.sellingPrice ?? initial?.price ?? 0),
        orderDate: mode === "edit" && initial ? initial.orderDate ?? ensureLocalDateTime(orderDate) : ensureLocalDateTime(orderDate),
        status,
        paymentMethod: paymentMethod || undefined,
      };

      await onSubmit(values);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const customerOptions = customers.map((customer) => ({
    value: String(customer.id ?? customer.uuid ?? ""),
    label: customer.name ?? "Unnamed customer",
  }));

  // productOptions computed via memo above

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
          {mode === "create" ? "New sale" : "Edit sale"}
        </h2>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </div>
          ) : null}

          <label className="space-y-2">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Customer {mode === "edit" && <span className="text-xs text-zinc-500">(optional)</span>}</span>
            <select
              className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              required={mode === "create"}
            >
              <option value="">Select customer</option>
              {customerOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-2">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Product {mode === "edit" && <span className="text-xs text-zinc-500">(optional)</span>}</span>
            <select
              className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              required={mode === "create"}
            >
              <option value="">
                {mode === "create" && stockLoading ? "Loading stock..." : "Select product"}
              </option>
              {productOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {mode === "create" && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Showing only products that are Active and in stock.
              </p>
            )}
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-2">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Quantity</span>
              <input
                type="number"
                min="1"
                max={mode === "create" && availableForSelected != null && availableForSelected > 0 ? String(availableForSelected) : undefined}
                step="1"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                required
              />
              {mode === "create" && availableForSelected != null ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Available stock: {availableForSelected}
                </p>
              ) : null}
            </label>

            <label className="space-y-2">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as SaleStatus)}
                className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="UNPAID">UNPAID</option>
                <option value="PARTIAL">PARTIAL</option>
                <option value="PAID">PAID</option>
              </select>
            </label>
          </div>

          <label className="space-y-2">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Payment Method</span>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              disabled={status === "UNPAID"}
              className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:disabled:bg-zinc-900/50 dark:disabled:text-zinc-600"
            >
              <option value="">Select payment method</option>
              <option value="CASH">CASH</option>
              <option value="CARD">CARD</option>
              <option value="ABA">ABA</option>
              <option value="ACLEDA">ACLEDA</option>
              <option value="WING">WING</option>
            </select>
            {status === "UNPAID" && (
              <p className="text-xs text-amber-600 dark:text-amber-400">Payment method only available for PARTIAL or PAID sales</p>
            )}
          </label>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving…" : mode === "create" ? "Create sale" : "Update sale"}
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
