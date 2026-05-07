"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPayment, deletePayment, listPayments, updatePayment } from "@/lib/payments-api";
import { listSales } from "@/lib/sales-api";
import type { Payment, PaymentInput } from "@/types/payment";
import type { Sale } from "@/types/sale";
import { PaymentFormModal } from "./PaymentFormModal";
import { PaymentRowMenu } from "./PaymentRowMenu";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";

const PAGE_SIZE = 10;
const COUNT_FALLBACK_PAGE_SIZE = 50000;

function formatDateTime(value: string): string {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

function formatAmount(value: number): string {
  return Number.isFinite(value) ? `$${value.toFixed(2)}` : "$0.00";
}

export function PaymentListClient() {
  const [items, setItems] = useState<Payment[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [dbTotalCount, setDbTotalCount] = useState<number | null>(null);
  const countFetchStartedRef = useRef(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editing, setEditing] = useState<Payment | null>(null);

  const [searchDraft, setSearchDraft] = useState("");
  const [searchApplied, setSearchApplied] = useState("");

  const [sales, setSales] = useState<Sale[]>([]);

  const getSaleLabel = (row: Payment): string => {
    if (row.sale != null) {
      if (typeof row.sale === "number") return `Sale #${row.sale}`;
      if (typeof row.sale === "object") {
        if (row.sale.id != null) return `Sale #${row.sale.id}`;
        if (row.sale.uuid != null) return `Sale ${row.sale.uuid}`;
      }
    }

    if (row.saleId != null) {
      return `Sale #${row.saleId}`;
    }

    return "Unknown sale";
  };

  const loadSales = useCallback(async () => {
    try {
      const res = await listSales({ pageSize: 1000 });
      setSales(res.items);
    } catch (error) {
      console.error("Failed to load sales for payments:", error);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      const isSearchActive = searchApplied.trim() !== "";
      const res = await listPayments({
        pageNumber: isSearchActive ? 0 : page,
        pageSize: isSearchActive ? COUNT_FALLBACK_PAGE_SIZE : PAGE_SIZE,
        search: searchApplied ? searchApplied : undefined,
      });

      setItems(res.items);
      setTotalPages(isSearchActive ? 1 : res.totalPages);
      setTotalElements(isSearchActive ? res.items.length : res.totalElements);
      if (isSearchActive) {
        setDbTotalCount(null);
        countFetchStartedRef.current = true;
      }

      if (
        !isSearchActive &&
        !countFetchStartedRef.current &&
        res.totalElements <= PAGE_SIZE
      ) {
        countFetchStartedRef.current = true;
        const big = await listPayments({
          pageNumber: 0,
          pageSize: COUNT_FALLBACK_PAGE_SIZE,
        });
        setDbTotalCount(big.items.length);
      }
    } catch (e) {
      setListError(e instanceof Error ? e.message : "Failed to load payments");
      setItems([]);
      setTotalPages(0);
      setTotalElements(0);
    } finally {
      setLoading(false);
    }
  }, [page, searchApplied]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadSales();
  }, [loadSales]);

  function handleSearch() {
    setPage(0);
    setDbTotalCount(null);
    countFetchStartedRef.current = false;
    setSearchApplied(searchDraft.trim());
  }

  async function handleDelete(row: Payment) {
    if (!confirm(`Delete payment #${row.id ?? "?"}?`)) return;
    try {
      if (row.id == null) throw new Error("Missing payment id for delete");
      await deletePayment(row.id);
      setDbTotalCount(null);
      countFetchStartedRef.current = false;
      if (items.length === 1 && page > 0) {
        setPage(page - 1);
      } else {
        await load();
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : "Delete failed");
    }
  }

  async function handleSave(values: PaymentInput) {
    if (modalMode === "create") {
      await createPayment(values);
    } else if (editing) {
      if (editing.id == null) throw new Error("Missing payment id for update");
      await updatePayment(editing.id, values);
    }
    setDbTotalCount(null);
    countFetchStartedRef.current = false;
    await load();
  }

  const pageNumbers = getPageNumbers(page + 1, totalPages);

  const effectiveTotal =
    dbTotalCount != null
      ? dbTotalCount
      : totalElements > 0
      ? totalElements
      : items.length;

  const effectiveTotalPages =
    effectiveTotal > 0 ? Math.ceil(effectiveTotal / PAGE_SIZE) : 0;

  const effectivePageNumbers =
    effectiveTotalPages > 0 ? getPageNumbers(page + 1, effectiveTotalPages) : [];

  const isSearchActive = searchApplied.trim() !== "";
  const start = page * PAGE_SIZE + 1;
  const end =
    effectiveTotal > 0 ? Math.min((page + 1) * PAGE_SIZE, effectiveTotal) : items.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-zinc-50 dark:bg-zinc-950">
      <DashboardTopBar
        title="Payments"
        searchSlot={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              placeholder="Search by sale, method…"
              className="min-w-55 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            />
            <button
              type="button"
              onClick={handleSearch}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
            >
              Search
            </button>
            {searchApplied.trim() !== "" && (
              <button
                type="button"
                onClick={() => {
                  setSearchDraft("");
                  setSearchApplied("");
                  setPage(0);
                  setDbTotalCount(null);
                  countFetchStartedRef.current = false;
                }}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Clear
              </button>
            )}
          </div>
        }
      />

      <div className="relative flex min-h-0 flex-1 flex-col p-4">
        {listError && (
          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            {listError}
          </div>
        )}

        <div className="overflow-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-200 border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/80">
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">ID</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Sale</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Method</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Amount</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Payment date</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-700 dark:text-zinc-300">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-zinc-500">
                    Loading…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-zinc-500">
                    {isSearchActive ? `No results for "${searchApplied}".` : "No payments found."}
                  </td>
                </tr>
              ) : (
                items.map((row, idx) => (
                  <tr
                    key={row.id != null ? String(row.id) : `payment-${idx}`}
                    className="border-b border-zinc-100 last:border-0 dark:border-zinc-800"
                  >
                    <td className="px-4 py-3 tabular-nums text-zinc-900 dark:text-zinc-100">{row.id ?? "—"}</td>
                    <td className="px-4 py-3 text-zinc-900 dark:text-zinc-100">{getSaleLabel(row)}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{row.paymentMethod}</td>
                    <td className="px-4 py-3 tabular-nums text-zinc-600 dark:text-zinc-400">{formatAmount(row.amount)}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{formatDateTime(row.paymentDate)}</td>
                    <td className="px-4 py-3 text-right">
                      <PaymentRowMenu
                        onEdit={() => {
                          setEditing(row);
                          setModalMode("edit");
                          setModalOpen(true);
                        }}
                        onDelete={() => handleDelete(row)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          <span>
            {items.length === 0 ? "0 records" : `Showing ${start}–${end} of ${effectiveTotal}`}
          </span>
          <div className="flex items-center gap-1">
            {isSearchActive ? null : (
              <>
                <button
                  type="button"
                  disabled={page <= 0}
                  className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-40 dark:border-zinc-600"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  ‹
                </button>
                {effectivePageNumbers.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`min-w-8 rounded px-2 py-1 ${
                      n === page + 1
                        ? "bg-sky-600 text-white"
                        : "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800"
                    }`}
                    onClick={() => setPage(n - 1)}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={page >= effectiveTotalPages - 1 || effectiveTotalPages === 0}
                  className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-40 dark:border-zinc-600"
                  onClick={() => setPage((p) => Math.min(effectiveTotalPages - 1, p + 1))}
                >
                  ›
                </button>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          className="fixed bottom-8 right-8 flex h-14 w-14 items-center justify-center rounded-full bg-sky-600 text-2xl font-light text-white shadow-lg hover:bg-sky-700"
          aria-label="Add payment"
          onClick={() => {
            setEditing(null);
            setModalMode("create");
            setModalOpen(true);
          }}
        >
          +
        </button>
      </div>

      <PaymentFormModal
        open={modalOpen}
        mode={modalMode}
        initial={editing}
        sales={sales}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSubmit={handleSave}
      />
    </div>
  );
}

function getPageNumbers(current: number, total: number): number[] {
  if (total <= 0) return [];
  const windowSize = 3;
  const start = Math.max(1, Math.min(current - 1, total - windowSize + 1));
  const end = Math.min(total, start + windowSize - 1);
  const out: number[] = [];
  for (let i = start; i <= end; i += 1) out.push(i);
  return out;
}
