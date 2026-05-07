/**
 * Spring: @RequestMapping("/api/v1/supplier") — base path must stay in sync.
 *
 * Expected by this UI:
 * - POST   /api/v1/supplier                       body: SupplierRequest, returns void
 * - GET    /api/v1/supplier/{id}                -> SupplierResponse
 * - PATCH  /api/v1/supplier/{id}                body: SupplierRequest, returns SupplierResponse
 * - DELETE /api/v1/supplier/{id}
 * - GET    /api/v1/supplier?pageNumber=0&pageSize=25 -> Page<SupplierResponse>
 */

import { apiFetch, apiUrl } from "@/lib/api";
import type { Supplier, SupplierInput } from "@/types/supplier";

const BASE_PATH = "/api/v1/supplier";
const FALLBACK_BASE_PATH = "/api/v1/suppliers";

export type SpringPage<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
};

export type ListSuppliersParams = {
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

function normalizeSupplierRow(raw: unknown): Supplier {
  if (raw == null) return { name: "—" } as Supplier;

  if (typeof raw === "string") {
    const s = raw.trim();
    return { name: s || "—" } as Supplier;
  }

  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { name: "—", id: raw } as Supplier;
  }

  if (!isPlainObject(raw)) return raw as Supplier;

  let normalized = { ...raw } as Record<string, unknown>;

  const innerKeys = ["supplier", "entity", "item", "payload", "body", "value", "model"];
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

  if (normalized.supplier_id != null && normalized.id == null) {
    normalized.id = pickNumber(normalized.supplier_id);
  }
  if (normalized.supplier_name != null && normalized.name == null) {
    normalized.name = String(normalized.supplier_name);
  }
  if (normalized.created_at != null && normalized.createdAt == null) {
    normalized.createdAt = String(normalized.created_at);
  }
  if (normalized.status == null) {
    normalized.status = true;
  } else if (typeof normalized.status !== "boolean") {
    const s = String(normalized.status).toLowerCase();
    normalized.status = s === "true" || s === "active" || s === "1";
  }

  return normalized as Supplier;
}

function normalizePageResponse(
  data: unknown,
  fallbackPage: number,
  fallbackSize: number
): {
  items: Supplier[];
  totalPages: number;
  totalElements: number;
  page: number;
  size: number;
} {
  if (Array.isArray(data)) {
    return {
      items: data.map(normalizeSupplierRow) as Supplier[],
      totalPages: 1,
      totalElements: data.length,
      page: fallbackPage,
      size: fallbackSize,
    };
  }
  const p = data as Partial<SpringPage<Supplier>> & Record<string, unknown>;
  if (p?.content && Array.isArray(p.content)) {
    const totalElements =
      pickNumber(p.totalElements) ??
      pickNumber(p.totalElement) ??
      pickNumber(p.totalCount) ??
      pickNumber(p.total_rows);

    const totalPages =
      pickNumber(p.totalPages) ??
      pickNumber(p.totalPage) ??
      0;

    const page =
      pickNumber(p.number) ??
      pickNumber(p.pageNumber) ??
      fallbackPage;

    const size =
      pickNumber(p.size) ??
      pickNumber(p.pageSize) ??
      fallbackSize;

    return {
      items: p.content.map(normalizeSupplierRow) as Supplier[],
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

async function supplierFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await apiFetch(`${BASE_PATH}${path}`, init);
  if (res.status !== 404 && res.status !== 405) return res;
  return apiFetch(`${FALLBACK_BASE_PATH}${path}`, init);
}

export async function listSuppliers(
  params: ListSuppliersParams = {}
): Promise<{
  items: Supplier[];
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

  const res = await supplierFetch(`?${qs.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(await readError(res));
  }
  const data: unknown = await res.json();
  return normalizePageResponse(data, pageNumber, pageSize);
}

export async function getSupplierById(id: number): Promise<Supplier> {
  const res = await supplierFetch(`/${id}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Supplier>;
}

export async function createSupplier(body: SupplierInput): Promise<void> {
  const res = await supplierFetch("", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  // Your controller returns void, so body is usually empty.
}

export async function updateSupplier(idOrUuid: number | string, body: SupplierInput): Promise<Supplier> {
  const res = await supplierFetch(`/${idOrUuid}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  if (res.status === 204) return { ...body, id: typeof idOrUuid === "number" ? idOrUuid : undefined } as Supplier;
  return res.json() as Promise<Supplier>;
}

export async function deleteSupplier(idOrUuid: number | string): Promise<void> {
  const res = await supplierFetch(`/${idOrUuid}`, { method: "DELETE" });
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
export function suppliersEndpoint(): string {
  return apiUrl(BASE_PATH);
}
