/**
 * Spring: @RequestMapping("/api/v1/stock") — base path must stay in sync.
 *
 * Expected by this UI:
 * - POST   /api/v1/stock                       body: StockInput, returns void
 * - GET    /api/v1/stock/{id}                  -> Stock
 * - PATCH  /api/v1/stock/{id}                  body: StockInput, returns Stock
 * - DELETE /api/v1/stock/{id}
 * - GET    /api/v1/stock?pageNumber=0&pageSize=25 -> Page<Stock>
 */

import { apiFetch, apiUrl } from "@/lib/api";
import type { Stock, StockInput } from "@/types/stock";

const BASE_PATH = "/api/v1/stock";

export type SpringPage<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
};

export type ListStocksParams = {
  pageNumber?: number;
  pageSize?: number;
  search?: string;
};

function pickNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }

  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return (
      pickNumber(obj.value) ??
      pickNumber(obj.number) ??
      pickNumber(obj.count) ??
      pickNumber(obj.total) ??
      pickNumber(obj.totalElements)
    );
  }

  return undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeStockRow(raw: unknown): Stock {
  if (!isPlainObject(raw)) return raw as Stock;
  const r = { ...raw } as Record<string, unknown>;

  // Common wrappers
  const innerKeys = ["stock", "entity", "item", "payload", "data", "value", "model"];
  for (const k of innerKeys) {
    const inner = r[k];
    if (isPlainObject(inner)) {
      Object.assign(r, inner);
      break;
    }
  }

  // Flatten a nested product if present
  if (isPlainObject(r.product)) {
    const p = r.product as Record<string, unknown>;
    if (r.productId == null && p.id != null) r.productId = p.id as any;
    if (r.productId == null && p.uuid != null) r.productId = p.uuid as any;
    if (r.productId == null && p.uid != null) r.productId = p.uid as any;
  }

  // Snake_case fallbacks
  if (r.product_id != null && r.productId == null) r.productId = r.product_id as any;
  if (r.movement_type != null && r.movementType == null) r.movementType = r.movement_type as any;
  if (r.created_at != null && r.createdAt == null) r.createdAt = r.created_at as any;
  if (r.create_at != null && r.createdAt == null) r.createdAt = r.create_at as any;
  if (r.createAt != null && r.createdAt == null) r.createdAt = r.createAt as any;
  if (r.createdTime != null && r.createdAt == null) r.createdAt = r.createdTime as any;
  if (r.timestamp != null && r.createdAt == null) r.createdAt = r.timestamp as any;
  if (r.uid != null && r.uuid == null) r.uuid = String(r.uid);

  // Ensure qty numeric if backend sends string
  if (r.qty != null && typeof r.qty !== "number") {
    const n = Number(r.qty);
    if (Number.isFinite(n)) r.qty = n;
  }

  return r as Stock;
}

export async function listStocks(params: ListStocksParams = {}) {
  const { pageNumber = 0, pageSize = 25, search } = params;
  // IMPORTANT: `new URL("/api/...")` is invalid without a base URL.
  // Build the query string manually and let `apiFetch`/rewrites handle same-origin.
  const qs = new URLSearchParams();
  qs.set("pageNumber", String(pageNumber));
  qs.set("pageSize", String(pageSize));
  // Spring Data default `Pageable` params
  qs.set("page", String(pageNumber));
  qs.set("size", String(pageSize));
  if (search) qs.set("search", search);

  const res = await apiFetch(`${BASE_PATH}?${qs.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await res.text());
  const data = (await res.json()) as unknown;

  if (typeof data === "object" && data !== null) {
    const obj = data as Record<string, unknown>;
    const content = Array.isArray(obj.content)
      ? obj.content
      : Array.isArray(obj.items)
        ? obj.items
        : Array.isArray(obj.list)
          ? obj.list
          : [];
    const totalElements =
      pickNumber(obj.totalElements) ??
      pickNumber(obj.totalElement) ??
      pickNumber(obj.total) ??
      pickNumber(obj.totalCount) ??
      pickNumber(obj.total_rows) ??
      (content.length > 0 ? content.length : 0);

    const size = pickNumber(obj.size) ?? pickNumber(obj.pageSize) ?? pageSize;
    const number = pickNumber(obj.number) ?? pickNumber(obj.pageNumber) ?? pageNumber;

    let totalPages =
      pickNumber(obj.totalPages) ??
      pickNumber(obj.totalPage) ??
      pickNumber(obj.pages) ??
      0;
    if (totalPages <= 0 && totalElements > 0 && size > 0) {
      totalPages = Math.max(1, Math.ceil(totalElements / size));
    }

    return {
      items: content.map(normalizeStockRow) as Stock[],
      totalElements,
      totalPages,
      size,
      number,
    };
  }

  return {
    items: [],
    totalElements: 0,
    totalPages: 0,
    size: pageSize,
    number: pageNumber,
  };
}

export async function createStock(values: StockInput) {
  const res = await apiFetch(apiUrl(BASE_PATH), {
    method: "POST",
    body: JSON.stringify(values),
  });
  if (!res.ok) throw new Error(await res.text());
  return;
}

export async function getStock(id: number | string) {
  const res = await apiFetch(apiUrl(`${BASE_PATH}/${id}`));
  return (await res.json()) as Stock;
}

export async function updateStock(id: number | string, values: StockInput) {
  const res = await apiFetch(apiUrl(`${BASE_PATH}/${id}`), {
    method: "PATCH",
    body: JSON.stringify(values),
  });
  if (!res.ok) throw new Error(await res.text());
  return (await res.json()) as Stock;
}

export async function deleteStock(id: number | string) {
  const res = await apiFetch(apiUrl(`${BASE_PATH}/${id}`), {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await res.text());
  return;
}
