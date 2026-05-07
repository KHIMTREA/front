"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";
import { listCustomers } from "@/lib/customers-api";
import { listSuppliers } from "@/lib/suppliers-api";
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
  updateTransaction,
} from "@/lib/transactions-api";
import type { Customer } from "@/types/customer";
import type { Supplier } from "@/types/supplier";
import type { Transaction, TransactionInput } from "@/types/transaction";
import { TransactionFormModal } from "./TransactionFormModal";
import { TransactionRowMenu } from "./TransactionRowMenu";

const PAGE_SIZE = 10;
const COUNT_FALLBACK_PAGE_SIZE = 50000;

function formatAmount(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? `$${n.toFixed(2)}` : "$0.00";
}

function formatDateTime(value: string | undefined): string {
  if (!value) return "-";
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

function relationId(value: unknown): string | undefined {
  if (value == null) return undefined;
  if (typeof value === "number" || typeof value === "string") return String(value);
  if (typeof value === "object") {
    const obj = value as { id?: unknown; uuid?: unknown };
    const id = obj.id ?? obj.uuid;
    return id == null ? undefined : String(id);
  }
  return undefined;
}

export function TransactionListClient() {
  const [items, setItems] = useState<Transaction[]>([]);
  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [dbTotalCount, setDbTotalCount] = useState<number | null>(null);
  const countFetchStartedRef = useRef(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editing, setEditing] = useState<Transaction | null>(null);

  const [searchDraft, setSearchDraft] = useState("");
  const [searchApplied, setSearchApplied] = useState("");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const getCustomerName = useCallback(
    (row: Transaction): string => {
      if (row.customer && typeof row.customer === "object" && "name" in row.customer) {
        return row.customer.name ?? "Unnamed customer";
      }
      const id = row.customerId ?? relationId(row.customer);
      if (id != null) {
        const resolved = customers.find(
          (customer) => String(customer.id ?? customer.uuid) === String(id)
        );
        return resolved?.name ?? `Customer #${id}`;
      }
      return "-";
    },
    [customers]
  );

  const getSupplierName = useCallback(
    (row: Transaction): string => {
      if (row.supplier && typeof row.supplier === "object" && "name" in row.supplier) {
        return row.supplier.name ?? "Unnamed supplier";
      }
      const id = row.supplierId ?? relationId(row.supplier);
      if (id != null) {
        const resolved = suppliers.find(
          (supplier) => String(supplier.id ?? supplier.uuid) === String(id)
        );
        return resolved?.name ?? `Supplier #${id}`;
      }
      return "-";
    },
    [suppliers]
  );

  const loadLookups = useCallback(async () => {
    try {
      const [customerRes, supplierRes] = await Promise.all([
        listCustomers({ pageSize: 1000 }),
        listSuppliers({ pageSize: 1000 }),
      ]);
      setCustomers(customerRes.items);
      setSuppliers(supplierRes.items);
    } catch (e) {
      console.error("Failed to load transaction lookups:", e);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      const isSearchActive = searchApplied.trim() !== "";
      const res = await listTransactions({
        pageNumber: isSearchActive ? 0 : page,
        pageSize: isSearchActive ? COUNT_FALLBACK_PAGE_SIZE : PAGE_SIZE,
        search: isSearchActive ? searchApplied : undefined,
      });

      const ordered = [...res.items].sort((a, b) => {
        const aId = typeof a.id === "number" ? a.id : Number.MAX_SAFE_INTEGER;
        const bId = typeof b.id === "number" ? b.id : Number.MAX_SAFE_INTEGER;
        return aId - bId;
      });

      setItems(ordered);
      setTotalElements(isSearchActive ? ordered.length : res.totalElements);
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
        const big = await listTransactions({
          pageNumber: 0,
          pageSize: COUNT_FALLBACK_PAGE_SIZE,
        });
        setDbTotalCount(big.items.length);
      }
    } catch (e) {
      setListError(e instanceof Error ? e.message : "Failed to load transactions");
      setItems([]);
      setTotalElements(0);
    } finally {
      setLoading(false);
    }
  }, [page, searchApplied]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  function handleSearch() {
    setPage(0);
    setDbTotalCount(null);
    countFetchStartedRef.current = false;
    setSearchApplied(searchDraft.trim());
  }

  async function handleDelete(row: Transaction) {
    const label = row.transactionCode || `#${row.id ?? "?"}`;
    if (!confirm(`Delete transaction "${label}"?`)) return;
    try {
      const identifier = row.uuid ?? row.id;
      if (identifier == null) throw new Error("Missing transaction identifier for delete");
      await deleteTransaction(identifier);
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

  async function handleSave(values: TransactionInput) {
    if (modalMode === "create") {
      await createTransaction(values);
    } else if (editing) {
      const identifier = editing.uuid ?? editing.id;
      if (identifier == null) throw new Error("Missing transaction identifier for update");
      await updateTransaction(identifier, values);
    }
    setDbTotalCount(null);
    countFetchStartedRef.current = false;
    await load();
  }

  const effectiveTotal =
    dbTotalCount != null ? dbTotalCount : totalElements > 0 ? totalElements : items.length;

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
        title="Transaction"
        searchSlot={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              placeholder="Search by code..."
              className="min-w-[240px] rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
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
          <table className="w-full min-w-[1180px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/80">
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">ID</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Code</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Type</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Customer</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Supplier</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Date</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Discount</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Tax</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Total</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Status</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-700 dark:text-zinc-300">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-zinc-500">
                    Loading...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-zinc-500">
                    {isSearchActive
                      ? `No results for "${searchApplied}".`
                      : "No transactions found."}
                  </td>
                </tr>
              ) : (
                items.map((row, idx) => (
                  <tr
                    key={row.id != null ? String(row.id) : row.uuid ?? `transaction-${idx}`}
                    className="border-b border-zinc-100 last:border-0 dark:border-zinc-800"
                  >
                    <td className="px-4 py-3 tabular-nums text-zinc-900 dark:text-zinc-100">{row.id ?? "-"}</td>
                    <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">{row.transactionCode || "-"}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{row.type || "-"}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{getCustomerName(row)}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{getSupplierName(row)}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{formatDateTime(row.date)}</td>
                    <td className="px-4 py-3 tabular-nums text-zinc-600 dark:text-zinc-400">{formatAmount(row.discountAmount)}</td>
                    <td className="px-4 py-3 tabular-nums text-zinc-600 dark:text-zinc-400">{formatAmount(row.tax)}</td>
                    <td className="px-4 py-3 tabular-nums text-zinc-600 dark:text-zinc-400">{formatAmount(row.totalAmount)}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{row.status ? "Active" : "Inactive"}</td>
                    <td className="px-4 py-3 text-right">
                      <TransactionRowMenu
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
            {items.length === 0 ? "0 records" : `Showing ${start}-${end} of ${effectiveTotal}`}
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
                  {"‹"}
                </button>
                {effectivePageNumbers.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`min-w-[2rem] rounded px-2 py-1 ${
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
                  onClick={() =>
                    setPage((p) => Math.min(effectiveTotalPages - 1, p + 1))
                  }
                >
                  {"›"}
                </button>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          className="fixed bottom-8 right-8 flex h-14 w-14 items-center justify-center rounded-full bg-sky-600 text-2xl font-light text-white shadow-lg hover:bg-sky-700"
          aria-label="Add transaction"
          onClick={() => {
            setEditing(null);
            setModalMode("create");
            setModalOpen(true);
          }}
        >
          +
        </button>
      </div>

      <TransactionFormModal
        open={modalOpen}
        mode={modalMode}
        initial={editing}
        customers={customers}
        suppliers={suppliers}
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
