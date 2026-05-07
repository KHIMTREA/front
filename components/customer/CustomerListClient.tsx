"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createCustomer, deleteCustomer, listCustomers, updateCustomer } from "@/lib/customers-api";
import type { Customer, CustomerInput } from "@/types/customer";
import { CustomerFormModal } from "./CustomerFormModal";
import { CustomerRowMenu } from "./CustomerRowMenu";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";

const PAGE_SIZE = 10;
const COUNT_FALLBACK_PAGE_SIZE = 50000;

function matchesSearch(row: Customer, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const targets = [row.name, row.email, row.phone, row.address].filter(Boolean) as string[];
  return targets.some((value) => value.toLowerCase().includes(q));
}

export function CustomerListClient() {
  const [items, setItems] = useState<Customer[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [dbTotalCount, setDbTotalCount] = useState<number | null>(null);
  const countFetchStartedRef = useRef(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editing, setEditing] = useState<Customer | null>(null);

  const [searchDraft, setSearchDraft] = useState("");
  const [searchApplied, setSearchApplied] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setListError(null);

    try {
      const isSearchActive = searchApplied.trim() !== "";
      const res = await listCustomers({
        pageNumber: isSearchActive ? 0 : page,
        pageSize: isSearchActive ? COUNT_FALLBACK_PAGE_SIZE : PAGE_SIZE,
        search: searchApplied || undefined,
      });

      const filtered = isSearchActive
        ? res.items.filter((row) => matchesSearch(row, searchApplied))
        : res.items;

      setItems(filtered);
      setTotalPages(isSearchActive ? 1 : res.totalPages);
      setTotalElements(isSearchActive ? filtered.length : res.totalElements);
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
        const big = await listCustomers({
          pageNumber: 0,
          pageSize: COUNT_FALLBACK_PAGE_SIZE,
        });
        setDbTotalCount(big.items.length);
      }
    } catch (e) {
      setListError(e instanceof Error ? e.message : "Failed to load customers");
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

  function handleSearch() {
    setPage(0);
    setDbTotalCount(null);
    countFetchStartedRef.current = false;
    setSearchApplied(searchDraft.trim());
  }

  async function handleDelete(row: Customer) {
    if (!confirm(`Delete customer "${row.name}"?`)) return;
    try {
      const identifier = row.uuid ?? row.id;
      if (identifier == null) throw new Error("Missing customer identifier for delete");
      await deleteCustomer(identifier);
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

  async function handleSave(values: CustomerInput) {
    if (modalMode === "create") {
      await createCustomer(values);
    } else if (editing) {
      const identifier = editing.uuid ?? editing.id;
      if (identifier == null) throw new Error("Missing customer identifier for update");
      await updateCustomer(identifier, values);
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
        title="Customer"
        searchSlot={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              placeholder="Search by name, email or phone…"
              className="min-w-[220px] rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500/30 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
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
          <table className="w-full min-w-[800px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/80">
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">id</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">name</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">email</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">phone</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">address</th>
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
                    {isSearchActive
                      ? `No results for "${searchApplied}".`
                      : "No customers found."}
                  </td>
                </tr>
              ) : (
                items.map((row, idx) => (
                  <tr
                    key={row.id != null ? String(row.id) : row.uuid ?? String(idx)}
                    className="border-b border-zinc-100 last:border-0 dark:border-zinc-800"
                  >
                    <td className="px-4 py-3 tabular-nums text-zinc-900 dark:text-zinc-100">
                      {row.id ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-zinc-900 dark:text-zinc-100">{row.name}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{row.email ?? "—"}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{row.phone ?? "—"}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{row.address ?? "—"}</td>
                    <td className="px-4 py-3">
                      <CustomerRowMenu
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
            {items.length === 0
              ? "0 records"
              : `Showing ${start}–${end} of ${effectiveTotal}`}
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
          aria-label="Add customer"
          onClick={() => {
            setEditing(null);
            setModalMode("create");
            setModalOpen(true);
          }}
        >
          +
        </button>
      </div>

      <CustomerFormModal
        open={modalOpen}
        mode={modalMode}
        initial={editing}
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
  for (let i = start; i <= end; i++) out.push(i);
  return out;
}
