/**
 * Spring: @RequestMapping("/api/v1/product") — base path must stay in sync.
 *
 * Expected by this UI:
 * - POST   /api/v1/product                       body: ProductRequest, returns void
 * - GET    /api/v1/product/{id}                -> ProductResponse
 * - PATCH  /api/v1/product/{id}                body: ProductRequestUpdate, returns ProductResponse
 * - DELETE /api/v1/product/{id}
 * - GET    /api/v1/product?pageNumber=0&pageSize=25 -> Page<ProductResponse>
 */

import { apiFetch, apiUrl } from "@/lib/api";
import type { Product, ProductInput } from "@/types/product";

const BASE_PATH = "/api/v1/product";

export type SpringPage<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
};

export type ListProductsParams = {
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

function normalizeProductRow(raw: unknown): Product {
  if (raw == null) return { name: "—" } as Product;

  if (typeof raw === "string") {
    const s = raw.trim();
    return { name: s || "—" } as Product;
  }

  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { name: "—", id: raw } as Product;
  }

  if (!isPlainObject(raw)) return raw as Product;

  let normalized = { ...raw } as Record<string, unknown>;

  const innerKeys = ["product", "entity", "item", "payload", "body", "value", "model"];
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

  if (normalized.product_id != null && normalized.id == null) {
    normalized.id = pickNumber(normalized.product_id);
  }
  if (normalized.category_id != null && normalized.categoryId == null) {
    normalized.categoryId = pickNumber(normalized.category_id);
  }
  if (normalized.cost_price != null && normalized.costPrice == null) {
    normalized.costPrice = Number(normalized.cost_price);
  }
  if (normalized.selling_price != null && normalized.sellingPrice == null) {
    normalized.sellingPrice = Number(normalized.selling_price);
  }
  if (normalized.reorder_level != null && normalized.reorderLevel == null) {
    normalized.reorderLevel = Number(normalized.reorder_level);
  }
  if (normalized.created_at != null && normalized.createdAt == null) {
    normalized.createdAt = String(normalized.created_at);
  }

  return normalized as Product;
}

function normalizePageResponse(
  data: unknown,
  fallbackPage: number,
  fallbackSize: number
): {
  items: Product[];
  totalPages: number;
  totalElements: number;
  page: number;
  size: number;
} {
  if (Array.isArray(data)) {
    return {
      items: data.map(normalizeProductRow) as Product[],
      totalPages: 1,
      totalElements: data.length,
      page: fallbackPage,
      size: fallbackSize,
    };
  }
  const p = data as Partial<SpringPage<Product>> & Record<string, unknown>;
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
      items: p.content.map(normalizeProductRow) as Product[],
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

export async function listProducts(
  params: ListProductsParams = {}
): Promise<{
  items: Product[];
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

export async function getProductById(id: number): Promise<Product> {
  const res = await apiFetch(`${BASE_PATH}/${id}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Product>;
}

export async function createProduct(body: ProductInput): Promise<void> {
  const res = await apiFetch(BASE_PATH, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  // Your controller returns void, so body is usually empty.
}

export async function updateProduct(idOrUuid: number | string, body: ProductInput): Promise<Product> {
  const res = await apiFetch(`${BASE_PATH}/${idOrUuid}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Product>;
}

export async function deleteProduct(idOrUuid: number | string): Promise<void> {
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
export function productsEndpoint(): string {
  return apiUrl(BASE_PATH);
}


