"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createPurchase,
  deletePurchase,
  listPurchases,
  updatePurchase,
} from "@/lib/purchases-api";
import { listProducts } from "@/lib/products-api";
import { listSuppliers } from "@/lib/suppliers-api";
import type { Purchase, PurchaseInput } from "@/types/purchase";
import type { Product } from "@/types/product";
import type { Supplier } from "@/types/supplier";
import { PurchaseFormModal } from "./PurchaseFormModal";
import { PurchaseRowMenu } from "./PurchaseRowMenu";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";

const PAGE_SIZE = 10;
const COUNT_FALLBACK_PAGE_SIZE = 50000; // large enough for most dev DBs

function supplierNameMatchesQuery(supplier: Supplier | number | undefined | null, query: string): boolean {
  if (!supplier) return false;
  const name = typeof supplier === "object" ? supplier.name : String(supplier);
  const n = name.toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((t) => n.includes(t));
}

export function PurchaseListClient() {
  const [items, setItems] = useState<Purchase[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Workaround if backend `Page.totalElements` is wrong (e.g. equals pageSize).
  // We compute "real total" by fetching with a large pageSize and using content length.
  const [dbTotalCount, setDbTotalCount] = useState<number | null>(null);
  const countFetchStartedRef = useRef(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editing, setEditing] = useState<Purchase | null>(null);

  const [searchDraft, setSearchDraft] = useState("");
  const [searchApplied, setSearchApplied] = useState("");

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const getSupplierName = (row: Purchase): string | undefined => {
    if (row.supplier != null) {
      if (typeof row.supplier === "number") return String(row.supplier);
      if (row.supplier.name) return row.supplier.name;
      if (row.supplier.id != null) return String(row.supplier.id);
    }
    if (row.supplierId != null) {
      const found = suppliers.find((sup) => sup.id === row.supplierId);
      return found?.name ?? String(row.supplierId);
    }
    return undefined;
  };

  const getProductName = (row: Purchase): string | undefined => {
    if (row.product != null) {
      if (typeof row.product === "number") return String(row.product);
      if (row.product.name) return row.product.name;
      if (row.product.id != null) return String(row.product.id);
    }
    if (row.productId != null) {
      const found = products.find((prod) => prod.id === row.productId);
      return found?.name ?? String(row.productId);
    }
    return undefined;
  };

  const loadSuppliers = useCallback(async () => {
    try {
      const res = await listSuppliers({ pageSize: 1000 }); // Load all suppliers
      setSuppliers(res.items);
    } catch (e) {
      console.error("Failed to load suppliers:", e);
    }
  }, []);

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
      const res = await listPurchases({
        pageNumber: isSearchActive ? 0 : page,
        pageSize: isSearchActive ? COUNT_FALLBACK_PAGE_SIZE : PAGE_SIZE,
        search: isSearchActive ? searchApplied : undefined,
      });
      const filtered = isSearchActive
        ? res.items.filter((p) =>
            supplierNameMatchesQuery(p.supplier, searchApplied) ||
            supplierNameMatchesQuery(p.product, searchApplied)
          )
        : res.items;

      const ordered = [...filtered].sort((a, b) => {
        const aId =
          typeof a.id === "number" ? a.id : Number.MAX_SAFE_INTEGER;
        const bId =
          typeof b.id === "number" ? b.id : Number.MAX_SAFE_INTEGER;
        return aId - bId;
      });

      setItems(ordered);
      setTotalPages(isSearchActive ? 1 : res.totalPages);
      setTotalElements(
        isSearchActive ? ordered.length : res.totalElements
      );
      if (isSearchActive) {
        // While searching, show total from the returned list.
        setDbTotalCount(null);
        countFetchStartedRef.current = true;
      }

      // If backend returns "totalElements" as pageSize (common bug), compute the total by content length.
      if (
        !isSearchActive &&
        !countFetchStartedRef.current &&
        res.totalElements <= PAGE_SIZE
      ) {
        countFetchStartedRef.current = true;
        const big = await listPurchases({
          pageNumber: 0,
          pageSize: COUNT_FALLBACK_PAGE_SIZE,
          search: searchApplied || undefined,
        });
        setDbTotalCount(big.items.length);
      }
    } catch (e) {
      setListError(e instanceof Error ? e.message : "Failed to load purchases");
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
    void loadSuppliers();
    void loadProducts();
  }, [loadSuppliers, loadProducts]);

  function handleSearch() {
    setPage(0);
    setDbTotalCount(null);
    countFetchStartedRef.current = false;
    setSearchApplied(searchDraft.trim());
  }

  function handleDelete(row: Purchase) {
    if (!confirm(`Delete purchase from ${getSupplierName(row)}?`)) return;
    void (async () => {
      try {
        // Backend path is typically UUID; tolerate `uid` as well.
        const identifier = row.uuid ?? (row.id != null ? row.id : undefined);
        if (identifier == null) throw new Error("Missing purchase identifier for delete");
        await deletePurchase(identifier);

        // Backend total count may have changed; recompute footer count.
        setDbTotalCount(null);
        countFetchStartedRef.current = false;

        // If we deleted the last item on this page, go back so user doesn't see empty table.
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

  async function handleSave(values: PurchaseInput) {
    if (modalMode === "create") {
      await createPurchase(values);
    } else if (editing) {
      const identifier = editing.uuid ?? (editing.id != null ? editing.id : undefined);
      if (identifier == null) throw new Error("Missing identifier for update");
      await updatePurchase(identifier, values);
    }

    // Backend total count may have changed; recompute footer count.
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
        title="Purchase Order"
        searchSlot={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              placeholder="Search by supplier or product…"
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
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">ID</th>
                        <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Supplier</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Product</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Qty</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Price</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Total</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Order Date</th>
                <th className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">Status</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-700 dark:text-zinc-300">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                    Loading…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                    {isSearchActive
                      ? `No results for "${searchApplied}".`
                      : "No purchases found."}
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
                    <td className="px-4 py-3 text-zinc-900 dark:text-zinc-100">{getSupplierName(row) ?? "—"}</td>
                    <td className="px-4 py-3 text-zinc-900 dark:text-zinc-100">{getProductName(row) ?? "—"}</td>
                    <td className="px-4 py-3 tabular-nums text-zinc-900 dark:text-zinc-100">{row.qty ?? "—"}</td>
                    <td className="px-4 py-3 tabular-nums text-zinc-900 dark:text-zinc-100">{row.price != null ? row.price.toFixed(2) : "—"}</td>
                    <td className="px-4 py-3 tabular-nums text-zinc-900 dark:text-zinc-100">{row.totalAmount != null ? row.totalAmount.toFixed(2) : "—"}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {row.orderDate ? new Date(row.orderDate).toLocaleString() : "—"}
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {row.status ? "Active" : "Inactive"}
                    </td>
                    <td className="px-4 py-3">
                      <PurchaseRowMenu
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
                {effectivePageNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    className={`rounded border px-2 py-1 ${
                      num === page + 1
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-zinc-300 dark:border-zinc-600"
                    }`}
                    onClick={() => setPage(num - 1)}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={page >= effectiveTotalPages - 1}
                  className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-40 dark:border-zinc-600"
                  onClick={() => setPage((p) => Math.min(effectiveTotalPages - 1, p + 1))}
                >
                  ›
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-4 flex justify-start">
          <button
            type="button"
            onClick={() => {
              setModalMode("create");
              setEditing(null);
              setModalOpen(true);
            }}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
          >
            New Purchase Order
          </button>
        </div>

        <PurchaseFormModal
          open={modalOpen}
          mode={modalMode}
          initial={editing}
          suppliers={suppliers}
          products={products}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSave}
        />
      </div>
    </div>
  );
}

function getPageNumbers(current: number, total: number): number[] {
  const pages: number[] = [];
  const maxVisible = 5;
  let start = Math.max(1, current - Math.floor(maxVisible / 2));
  let end = Math.min(total, start + maxVisible - 1);
  start = Math.max(1, end - maxVisible + 1);
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  return pages;
}
