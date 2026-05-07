/**
 * Expected REST shape based on your Spring controller:
 *
 * POST   /api/v1/customer                 body: CustomerInput
 * GET    /api/v1/customer/{id}            -> Customer
 * PATCH  /api/v1/customer/{id}            body: CustomerInput
 * DELETE /api/v1/customer/{id}
 * GET    /api/v1/customer?pageNumber=0&pageSize=25 -> Page<Customer>
 */

import { apiFetch, apiUrl } from "@/lib/api";
import type { Customer, CustomerInput } from "@/types/customer";

const BASE_PATH = "/api/v1/customer";

export type SpringPage<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
};

export type ListCustomersParams = {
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

function normalizeCustomerRow(raw: unknown): Customer {
  if (raw == null) return { name: "—" } as Customer;
  if (typeof raw === "string") return { name: raw.trim() || "—" } as Customer;
  if (typeof raw === "number" && Number.isFinite(raw)) return { id: raw, name: "—" } as Customer;
  if (!isPlainObject(raw)) return raw as Customer;

  let normalized = { ...raw } as Record<string, unknown>;
  const innerKeys = ["customer", "entity", "item", "payload", "body", "value", "model"];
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

  if (normalized.customer_id != null && normalized.id == null) {
    normalized.id = pickNumber(normalized.customer_id);
  }
  if (normalized.customerId != null && normalized.id == null) {
    normalized.id = pickNumber(normalized.customerId);
  }
  if (normalized.customer_name != null && normalized.name == null) {
    normalized.name = String(normalized.customer_name);
  }
  if (normalized.customer_email != null && normalized.email == null) {
    normalized.email = String(normalized.customer_email);
  }
  if (normalized.customer_phone != null && normalized.phone == null) {
    normalized.phone = String(normalized.customer_phone);
  }
  if (normalized.customer_address != null && normalized.address == null) {
    normalized.address = String(normalized.customer_address);
  }
  if (normalized.uuid != null && typeof normalized.uuid !== "string") {
    normalized.uuid = String(normalized.uuid);
  }

  return normalized as Customer;
}

function normalizePageResponse(
  data: unknown,
  fallbackPage: number,
  fallbackSize: number
): {
  items: Customer[];
  totalPages: number;
  totalElements: number;
  page: number;
  size: number;
} {
  if (Array.isArray(data)) {
    return {
      items: data.map(normalizeCustomerRow) as Customer[],
      totalPages: 1,
      totalElements: data.length,
      page: fallbackPage,
      size: fallbackSize,
    };
  }

  const p = data as Partial<SpringPage<Customer>> & Record<string, unknown>;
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
      items: p.content.map(normalizeCustomerRow) as Customer[],
      totalPages,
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

export async function listCustomers(
  params: ListCustomersParams = {}
): Promise<{
  items: Customer[];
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

export async function getCustomerById(idOrUuid: number | string): Promise<Customer> {
  const res = await apiFetch(`${BASE_PATH}/${idOrUuid}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Customer>;
}

export async function createCustomer(body: CustomerInput): Promise<void> {
  const res = await apiFetch(BASE_PATH, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
}

export async function updateCustomer(
  idOrUuid: number | string,
  body: CustomerInput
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

export async function deleteCustomer(idOrUuid: number | string): Promise<void> {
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

export function customersEndpoint(): string {
  return apiUrl(BASE_PATH);
}
