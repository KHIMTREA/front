/**
 * Spring: @RequestMapping("/api/v1/purchase") — base path must stay in sync.
 *
 * Expected by this UI:
 * - POST   /api/v1/purchase                       body: PurchaseRequest, returns void
 * - GET    /api/v1/purchase/{id}                -> PurchaseResponse
 * - PATCH  /api/v1/purchase/{id}                body: PurchaseRequest, returns PurchaseResponse
 * - DELETE /api/v1/purchase/{id}
 * - GET    /api/v1/purchase?pageNumber=0&pageSize=25 -> Page<PurchaseResponse>
 */

import { apiFetch, apiUrl } from "@/lib/api";
import type { Purchase, PurchaseInput } from "@/types/purchase";

const BASE_PATH = "/api/v1/purchase";

export type SpringPage<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
};

export type ListPurchasesParams = {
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

  // Some serializers may wrap values (rare, but handle defensively).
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

function normalizePurchaseRow(raw: unknown): Purchase {
  if (raw == null) return { orderDate: "" } as Purchase;

  if (typeof raw === "string") {
    const s = raw.trim();
    return { orderDate: s || "" } as Purchase;
  }

  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { orderDate: "", id: raw } as Purchase;
  }

  if (!isPlainObject(raw)) return raw as Purchase;

  let normalized = { ...raw } as Record<string, unknown>;

  const innerKeys = ["purchase", "entity", "item", "payload", "body", "value", "model"];
  for (const k of innerKeys) {
    const inner = normalized[k];
    if (isPlainObject(inner)) {
      normalized = { ...normalized, ...inner };
      break;
    }
  }

  const data = normalized.data;
  if (isPlainObject(data)) {
    normalized = { ...normalized, ...data };
  }

  if (normalized.supplier_id != null && normalized.supplierId == null) {
    normalized.supplierId = pickNumber(normalized.supplier_id);
  }
  if (normalized.product_id != null && normalized.productId == null) {
    normalized.productId = pickNumber(normalized.product_id);
  }
  if (normalized.qty != null && typeof normalized.qty !== "number") {
    normalized.qty = pickNumber(normalized.qty) ?? 0;
  }
  if (normalized.price != null && typeof normalized.price !== "number") {
    normalized.price = Number(normalized.price);
  }
  if (normalized.total_amount != null && normalized.totalAmount == null) {
    normalized.totalAmount = Number(normalized.total_amount);
  }
  if (normalized.order_date != null && normalized.orderDate == null) {
    normalized.orderDate = String(normalized.order_date);
  }
  if (normalized.created_at != null && normalized.createdAt == null) {
    normalized.createdAt = String(normalized.created_at);
  }

  return normalized as Purchase;
}

function normalizePageResponse(
  data: unknown,
  fallbackPage: number,
  fallbackSize: number
): {
  items: Purchase[];
  totalPages: number;
  totalElements: number;
  page: number;
  size: number;
} {
  if (Array.isArray(data)) {
    return {
      items: data.map(normalizePurchaseRow) as Purchase[],
      totalPages: 1,
      totalElements: data.length,
      page: fallbackPage,
      size: fallbackSize,
    };
  }
  const p = data as Partial<SpringPage<Purchase>> & Record<string, unknown>;
  if (p?.content && Array.isArray(p.content)) {
    const totalElements =
      pickNumber((p as any).totalElements) ??
      pickNumber((p as any).totalElement) ??
      pickNumber((p as any).totalCount) ??
      pickNumber((p as any).total_rows);

    const totalPages =
      pickNumber((p as any).totalPages) ??
      pickNumber((p as any).totalPage) ??
      0;

    const page =
      pickNumber((p as any).number) ??
      pickNumber((p as any).pageNumber) ??
      fallbackPage;

    const size =
      pickNumber((p as any).size) ??
      pickNumber((p as any).pageSize) ??
      fallbackSize;

    return {
      items: p.content.map(normalizePurchaseRow) as Purchase[],
      totalPages,
      // If backend does not send totalElements, show 0 rather than lying with content length.
      totalElements: totalElements ?? 0,
      page,
      size,
    };
  }
  return {
    items: [],
    totalPages: 0,
    totalElements: 0,
    page: fallbackPage,
    size: fallbackSize,
  };
}

export async function listPurchases(
  params: ListPurchasesParams = {}
): Promise<{
  items: Purchase[];
  totalPages: number;
  totalElements: number;
  page: number;
  size: number;
}> {
  const pageNumber = params.pageNumber ?? 0;
  const pageSize = params.pageSize ?? 25;
  const qs = new URLSearchParams();
  qs.set("pageNumber", String(pageNumber));
  qs.set("pageSize", String(pageSize));
  // Spring Data `Pageable` binds `page` + `size` by default (more common than pageNumber/pageSize).
  qs.set("page", String(pageNumber));
  qs.set("size", String(pageSize));
  if (params.search?.trim()) qs.set("search", params.search.trim());

  const res = await apiFetch(`${BASE_PATH}?${qs.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(await readError(res));
  }
  const data: unknown = await res.json();
  return normalizePageResponse(data, pageNumber, pageSize);
}

export async function getPurchaseById(id: number): Promise<Purchase> {
  const res = await apiFetch(`${BASE_PATH}/${id}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Purchase>;
}

export async function createPurchase(body: PurchaseInput): Promise<void> {
  const res = await apiFetch(BASE_PATH, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  // Your controller returns void, so body is usually empty.
}

export async function updatePurchase(idOrUuid: number | string, body: PurchaseInput): Promise<Purchase> {
  const res = await apiFetch(`${BASE_PATH}/${idOrUuid}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Purchase>;
}

export async function deletePurchase(idOrUuid: number | string): Promise<void> {
  const res = await apiFetch(`${BASE_PATH}/${idOrUuid}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await readError(res));
}

async function readError(res: Response): Promise<string> {
  try {
    const t = await res.text();
    if (!t) return `${res.status} ${res.statusText}`;
    try {
      const j = JSON.parse(t) as { message?: string; error?: string };
      return j.message ?? j.error ?? t;
    } catch {
      return t;
    }
  } catch {
    return `${res.status} ${res.statusText}`;
  }
}

/** Use for server-side or logging */
export function purchasesEndpoint(): string {
  return apiUrl(BASE_PATH);
}