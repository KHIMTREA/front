/**
 * Spring: @RequestMapping("/api/v1/payment") — base path must stay in sync.
 *
 * Expected by this UI:
 * - POST   /api/v1/payment                  body: PaymentInput, returns void
 * - GET    /api/v1/payment/{id}             -> Payment
 * - PATCH  /api/v1/payment/{id}             body: PaymentInput, returns Payment
 * - DELETE /api/v1/payment/{id}
 * - GET    /api/v1/payment?pageNumber=0&pageSize=25 -> Page<Payment>
 */

import { apiFetch, apiUrl } from "@/lib/api";
import type { Payment, PaymentInput, PaymentMethod } from "@/types/payment";

const BASE_PATH = "/api/v1/payment";

export type SpringPage<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
};

export type ListPaymentsParams = {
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

function normalizePaymentRow(raw: unknown): Payment {
  if (raw == null) {
    return {
      paymentMethod: "CASH",
      amount: 0,
      paymentDate: "",
    } as Payment;
  }

  if (!isPlainObject(raw)) return raw as Payment;

  let normalized = { ...raw } as Record<string, unknown>;

  const innerKeys = ["payment", "entity", "item", "payload", "body", "value", "model"];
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

  if (normalized.payment_id != null && normalized.id == null) {
    normalized.id = pickNumber(normalized.payment_id);
  }
  if (normalized.sale_id != null && normalized.saleId == null) {
    normalized.saleId = pickNumber(normalized.sale_id);
  }
  if (normalized.payment_method != null && normalized.paymentMethod == null) {
    normalized.paymentMethod = String(normalized.payment_method) as PaymentMethod;
  }
  if (normalized.amount != null && normalized.amount === "") {
    normalized.amount = Number(normalized.amount);
  }
  if (normalized.payment_date != null && normalized.paymentDate == null) {
    normalized.paymentDate = String(normalized.payment_date);
  }

  return normalized as Payment;
}

function normalizePageResponse(
  data: unknown,
  fallbackPage: number,
  fallbackSize: number
): {
  items: Payment[];
  totalPages: number;
  totalElements: number;
  page: number;
  size: number;
} {
  if (Array.isArray(data)) {
    return {
      items: data.map(normalizePaymentRow) as Payment[],
      totalPages: 1,
      totalElements: data.length,
      page: fallbackPage,
      size: fallbackSize,
    };
  }

  const p = data as Partial<SpringPage<Payment>> & Record<string, unknown>;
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
      items: p.content.map(normalizePaymentRow) as Payment[],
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

export async function listPayments(
  params: ListPaymentsParams = {}
): Promise<{
  items: Payment[];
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

export async function getPaymentById(id: number): Promise<Payment> {
  const res = await apiFetch(`${BASE_PATH}/${id}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Payment>;
}

export async function createPayment(body: PaymentInput): Promise<void> {
  const res = await apiFetch(BASE_PATH, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
}

export async function updatePayment(
  id: number,
  body: PaymentInput
): Promise<void> {
  const res = await apiFetch(`${BASE_PATH}/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  if (res.status !== 204) {
    await res.json();
  }
}

export async function deletePayment(id: number): Promise<void> {
  const res = await apiFetch(`${BASE_PATH}/${id}`, { method: "DELETE" });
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

export function paymentsEndpoint(): string {
  return apiUrl(BASE_PATH);
}
