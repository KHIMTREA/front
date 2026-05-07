"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createStock,
  deleteStock,
  listStocks,
  updateStock,
} from "@/lib/stocks-api";
import { listProducts } from "@/lib/products-api";
import type { Stock, StockInput } from "@/types/stock";
import type { Product } from "@/types/product";
import { StockFormModal } from "./StockFormModal";
import { StockRowMenu } from "./StockRowMenu";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";
import { formatLocalDateTime } from "@/lib/format-datetime";

const PAGE_SIZE = 10;
const COUNT_FALLBACK_PAGE_SIZE = 50000;

function stockCreatedAt(row: Stock): unknown {
  return (
    row.createdAt ??
    (row as any).created_at ??
    (row as any).create_at ??
    (row as any).createAt ??
    (row as any).createdTime ??
    (row as any).timestamp ??
    null
  );
}

export function StockListClient() {
  const [items, setItems] = useState<Stock[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [dbTotalCount, setDbTotalCount] = useState<number | null>(null);
  const countFetchStartedRef = useRef(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editing, setEditing] = useState<Stock | null>(null);

  const [products, setProducts] = useState<Product[]>([]);

  const [searchDraft, setSearchDraft] = useState("");
  const [searchApplied, setSearchApplied] = useState("");

  const getProductName = (row: Stock) => {
    if (row.product) {
      if (typeof row.product === "object") {
        return row.product.name ?? String((row.product as any).id ?? (row.product as any).uuid ?? (row.product as any).uid);
      }
    }

    const idCandidate = row.productId ?? (row as any).product_id;
    if (idCandidate != null) {
      const resolved = products.find(
        (product) => String(product.id ?? (product as any).uuid ?? (product as any).uid) === String(idCandidate)
      );
      return resolved?.name ?? String(idCandidate);
    }

    return undefined;
  };

  const loadProducts = useCallback(async () => {
    try {
      const res = await listProducts({ pageSize: 1000 });
      setProducts(res.items);
    } catch (e) {
      console.error("Failed to load products:", e);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      const isSearchActive = searchApplied.trim() !== "";
      const res = await listStocks({
        pageNumber: isSearchActive ? 0 : page,
        pageSize: isSearchActive ? COUNT_FALLBACK_PAGE_SIZE : PAGE_SIZE,
        search: isSearchActive ? searchApplied : undefined,
      });

      const ordered = [...res.items].sort((a, b) => {
        const aId =
          typeof a.id === "number" ? a.id : Number.MAX_SAFE_INTEGER;
        const bId =
          typeof b.id === "number" ? b.id : Number.MAX_SAFE_INTEGER;
        return aId - bId;
      });

      setItems(ordered);
      setTotalPages(res.totalPages);
      setTotalElements(res.totalElements);
    } catch (e) {
      setListError(
        e instanceof Error ? e.message : "Failed to load stock movements"
      );
    } finally {
      setLoading(false);
    }
  }, [page, searchApplied]);

  const loadTotalCount = useCallback(async () => {
    if (countFetchStartedRef.current) return;
    countFetchStartedRef.current = true;
    try {
      const res = await listStocks({ pageSize: COUNT_FALLBACK_PAGE_SIZE });
      setDbTotalCount(res.items.length);
    } catch (e) {
      console.error("Failed to load total count:", e);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    // If backend pagination metadata is missing/wrong, Next can become disabled.
    // When we suspect there are more rows than the first page, fetch a big page to get a real count.
    if (searchApplied) return;
    if (countFetchStartedRef.current) return;
    if (items.length === PAGE_SIZE && (totalPages <= 1 || totalElements <= PAGE_SIZE)) {
      void loadTotalCount();
    }
  }, [items.length, totalElements, totalPages, searchApplied, loadTotalCount]);

  function handleSearch() {
    setSearchDraft(searchDraft);
    setSearchApplied(searchDraft);
    setPage(0);
    setDbTotalCount(null);
    countFetchStartedRef.current = false;
  }

  function handleDelete(row: Stock) {
    if (!confirm(`Delete this stock movement?`)) return;
    void (async () => {
      try {
        const identifier = row.uuid ?? row.id;
        if (identifier == null)
          throw new Error("Missing stock identifier for delete");
        await deleteStock(identifier);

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
    })();
  }

  async function handleSave(values: StockInput) {
    if (modalMode === "create") {
      await createStock(values);
    } else if (editing) {
      const identifier = editing.uuid ?? (editing as any).uid ?? editing.id;
      if (identifier == null)
        throw new Error("Missing stock identifier for update");
      await updateStock(identifier, values);
    }

    setDbTotalCount(null);
    countFetchStartedRef.current = false;
    await load();
  }

  const getPageNumbers = (
    currentPage: number,
    totalPages: number
  ): number[] => {
    const pages: number[] = [];
    const maxPagesToShow = 5;
    const halfWindow = Math.floor(maxPagesToShow / 2);

    let start = Math.max(1, currentPage - halfWindow);
    let end = Math.min(totalPages, currentPage + halfWindow);

    if (end - start + 1 < maxPagesToShow) {
      if (start === 1) {
        end = Math.min(totalPages, start + maxPagesToShow - 1);
      } else {
        start = Math.max(1, end - maxPagesToShow + 1);
      }
    }

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    return pages;
  };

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
    effectiveTotalPages > 0
      ? getPageNumbers(page + 1, effectiveTotalPages)
      : [];

  const isSearchActive = searchApplied.trim() !== "";

  const start = page * PAGE_SIZE + 1;
  const end =
    effectiveTotal > 0
      ? Math.min((page + 1) * PAGE_SIZE, effectiveTotal)
      : items.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-zinc-50 dark:bg-zinc-950">
      <DashboardTopBar
        title="Stock Movements"
        searchSlot={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              placeholder="Search by product…"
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
          <table className="w-full min-w-[1000px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/80">
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">
                  ID
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">
                  Product
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">
                  Movement Type
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">
                  Quantity
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">
                  Created At
                </th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-700 dark:text-zinc-300">
                  Action
                </th>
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
                      : "No stock movements found."}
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
                    <td className="px-4 py-3 text-zinc-900 dark:text-zinc-100">
                      {getProductName(row) ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {row.movementType}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-zinc-600 dark:text-zinc-400">
                      {row.qty}
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {formatLocalDateTime(stockCreatedAt(row))}
                    </td>
                    <td className="px-4 py-3">
                      <StockRowMenu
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-zinc-600 dark:text-zinc-400">
            Showing {items.length > 0 ? start : 0} to {end} of {effectiveTotal}
          </div>

          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setPage(Math.max(0, page - 1))}
              disabled={page === 0}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              ← Previous
            </button>

            {effectivePageNumbers.map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => setPage(pageNum - 1)}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${
                  page === pageNum - 1
                    ? "bg-sky-600 text-white"
                    : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                }`}
              >
                {pageNum}
              </button>
            ))}

            <button
              type="button"
              onClick={() =>
                setPage(Math.min(effectiveTotalPages - 1, page + 1))
              }
              disabled={page >= effectiveTotalPages - 1}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              Next →
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalMode("create");
              setModalOpen(true);
            }}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
          >
            + New Movement
          </button>
        </div>
      </div>

      <StockFormModal
        open={modalOpen}
        mode={modalMode}
        initial={editing}
        products={products}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSubmit={handleSave}
      />
    </div>
  );
}
