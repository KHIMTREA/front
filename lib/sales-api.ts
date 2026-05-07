/**
 * Spring: @RequestMapping("/api/v1/sale") — base path must stay in sync.
 *
 * Expected by this UI:
 * - POST   /api/v1/sale                       body: SaleInput, returns void
 * - GET    /api/v1/sale/{id}                  -> Sale
 * - PATCH  /api/v1/sale/{id}                  body: SaleInput, returns Sale
 * - DELETE /api/v1/sale/{id}
 * - GET    /api/v1/sale?pageNumber=0&pageSize=25 -> Page<Sale>
 */

import { apiFetch, apiUrl } from "@/lib/api";
import type { Sale, SaleInput } from "@/types/sale";

const BASE_PATH = "/api/v1/sale";

export type SpringPage<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
};

export type ListSalesParams = {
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

function normalizeSaleRow(raw: unknown): Sale {
  if (raw == null) return { qty: 0, price: 0, totalAmount: 0, orderDate: "", status: "UNPAID" } as Sale;

  if (!isPlainObject(raw)) return raw as Sale;

  let normalized = { ...raw } as Record<string, unknown>;

  const innerKeys = ["sale", "entity", "item", "payload", "body", "value", "model"];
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

  if (normalized.sale_id != null && normalized.id == null) {
    normalized.id = pickNumber(normalized.sale_id);
  }
  if (normalized.customer_id != null && normalized.customerId == null) {
    normalized.customerId = pickNumber(normalized.customer_id);
  }
  if (normalized.product_id != null && normalized.productId == null) {
    normalized.productId = pickNumber(normalized.product_id);
  }
  if (normalized.order_date != null && normalized.orderDate == null) {
    normalized.orderDate = String(normalized.order_date);
  }
  if (normalized.total_amount != null && normalized.totalAmount == null) {
    normalized.totalAmount = Number(normalized.total_amount);
  }
  if (normalized.status != null && normalized.status !== "") {
    if (normalized.status === true) {
      normalized.status = "PAID";
    } else if (normalized.status === false) {
      normalized.status = "UNPAID";
    } else if (typeof normalized.status === "string") {
      normalized.status = normalized.status.toUpperCase();
    }
  }

  return normalized as Sale;
}

function normalizePageResponse(
  data: unknown,
  fallbackPage: number,
  fallbackSize: number
): {
  items: Sale[];
  totalPages: number;
  totalElements: number;
  page: number;
  size: number;
} {
  if (Array.isArray(data)) {
    return {
      items: data.map(normalizeSaleRow) as Sale[],
      totalPages: 1,
      totalElements: data.length,
      page: fallbackPage,
      size: fallbackSize,
    };
  }
  const p = data as Partial<SpringPage<Sale>> & Record<string, unknown>;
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
      items: p.content.map(normalizeSaleRow) as Sale[],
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

export async function listSales(
  params: ListSalesParams = {}
): Promise<{
  items: Sale[];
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

export async function getSaleById(idOrUuid: number | string): Promise<Sale> {
  const res = await apiFetch(`${BASE_PATH}/${idOrUuid}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Sale>;
}

export async function createSale(body: SaleInput): Promise<void> {
  const res = await apiFetch(BASE_PATH, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  // Your controller returns void, so body is usually empty.
}

export async function updateSale(
  idOrUuid: number | string,
  body: SaleInput
): Promise<void> {
  const res = await apiFetch(`${BASE_PATH}/${idOrUuid}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  if (res.status !== 204) {
    await res.json();
  }
}

export async function deleteSale(idOrUuid: number | string): Promise<void> {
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
export function salesEndpoint(): string {
  return apiUrl(BASE_PATH);
}
