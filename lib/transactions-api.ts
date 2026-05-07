/**
 * Expected Spring REST shape:
 * - POST   /api/v1/transaction                       body: TransactionInput
 * - GET    /api/v1/transaction/{idOrUuid}            -> Transaction
 * - PATCH  /api/v1/transaction/{idOrUuid}            body: TransactionInput
 * - DELETE /api/v1/transaction/{idOrUuid}
 * - GET    /api/v1/transaction?pageNumber=0&pageSize=25 -> Page<Transaction>
 *
 * If the backend controller is pluralized, this wrapper falls back to
 * /api/v1/transactions after a 404/405 from the singular path.
 */

import { apiFetch, apiUrl } from "@/lib/api";
import type { Transaction, TransactionInput } from "@/types/transaction";

const BASE_PATH = "/api/v1/transaction";
const FALLBACK_BASE_PATH = "/api/v1/transactions";

export type SpringPage<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
};

export type ListTransactionsParams = {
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

function toNumberOrNull(value: unknown): number | null | undefined {
  if (value == null || value === "") return value == null ? value : null;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function normalizeTransactionRow(raw: unknown): Transaction {
  if (raw == null) {
    return {
      transactionCode: "",
      type: "",
      date: "",
      status: false,
      totalAmount: 0,
    } as Transaction;
  }

  if (!isPlainObject(raw)) return raw as Transaction;

  let normalized = { ...raw } as Record<string, unknown>;
  const innerKeys = [
    "transaction",
    "entity",
    "item",
    "payload",
    "body",
    "value",
    "model",
  ];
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

  if (normalized.transaction_id != null && normalized.id == null) {
    normalized.id = pickNumber(normalized.transaction_id);
  }
  if (normalized.transaction_code != null && normalized.transactionCode == null) {
    normalized.transactionCode = String(normalized.transaction_code);
  }
  if (normalized.customer_id != null && normalized.customerId == null) {
    normalized.customerId = pickNumber(normalized.customer_id) ?? String(normalized.customer_id);
  }
  if (normalized.supplier_id != null && normalized.supplierId == null) {
    normalized.supplierId = pickNumber(normalized.supplier_id) ?? String(normalized.supplier_id);
  }
  if (normalized.discount_amount != null && normalized.discountAmount == null) {
    normalized.discountAmount = toNumberOrNull(normalized.discount_amount);
  }
  if (normalized.total_amount != null && normalized.totalAmount == null) {
    normalized.totalAmount = toNumberOrNull(normalized.total_amount);
  }
  if (normalized.created_at != null && normalized.createdAt == null) {
    normalized.createdAt = String(normalized.created_at);
  }
  if (normalized.updated_at != null && normalized.updatedAt == null) {
    normalized.updatedAt = String(normalized.updated_at);
  }
  if (normalized.tax != null) {
    normalized.tax = toNumberOrNull(normalized.tax);
  }
  if (normalized.status != null && typeof normalized.status !== "boolean") {
    const s = String(normalized.status).toLowerCase();
    normalized.status = s === "true" || s === "active" || s === "paid" || s === "1";
  }
  if (normalized.uuid != null && typeof normalized.uuid !== "string") {
    normalized.uuid = String(normalized.uuid);
  }

  return normalized as Transaction;
}

function normalizePageResponse(
  data: unknown,
  fallbackPage: number,
  fallbackSize: number
): {
  items: Transaction[];
  totalPages: number;
  totalElements: number;
  page: number;
  size: number;
} {
  if (Array.isArray(data)) {
    return {
      items: data.map(normalizeTransactionRow),
      totalPages: 1,
      totalElements: data.length,
      page: fallbackPage,
      size: fallbackSize,
    };
  }

  const p = data as Partial<SpringPage<Transaction>> & Record<string, unknown>;
  if (p?.content && Array.isArray(p.content)) {
    const totalElements =
      pickNumber(p.totalElements) ??
      pickNumber(p.totalElement) ??
      pickNumber(p.totalCount) ??
      pickNumber(p.total_rows);

    const totalPages =
      pickNumber(p.totalPages) ?? pickNumber(p.totalPage) ?? 0;

    const page =
      pickNumber(p.number) ??
      pickNumber(p.pageNumber) ??
      fallbackPage;

    const size =
      pickNumber(p.size) ??
      pickNumber(p.pageSize) ??
      fallbackSize;

    return {
      items: p.content.map(normalizeTransactionRow),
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

async function transactionFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await apiFetch(`${BASE_PATH}${path}`, init);
  if (res.status !== 404 && res.status !== 405) return res;
  return apiFetch(`${FALLBACK_BASE_PATH}${path}`, init);
}

export async function listTransactions(
  params: ListTransactionsParams = {}
): Promise<{
  items: Transaction[];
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
  qs.set("page", String(pageNumber));
  qs.set("size", String(pageSize));
  if (params.search?.trim()) qs.set("search", params.search.trim());

  const res = await transactionFetch(`?${qs.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));

  const data: unknown = await res.json();
  return normalizePageResponse(data, pageNumber, pageSize);
}

export async function getTransactionById(
  idOrUuid: number | string
): Promise<Transaction> {
  const res = await transactionFetch(`/${idOrUuid}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  const data: unknown = await res.json();
  return normalizeTransactionRow(data);
}

export async function createTransaction(body: TransactionInput): Promise<void> {
  const res = await transactionFetch("", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
}

export async function updateTransaction(
  idOrUuid: number | string,
  body: TransactionInput
): Promise<void> {
  const res = await transactionFetch(`/${idOrUuid}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  if (res.status !== 204) await res.text();
}

export async function deleteTransaction(idOrUuid: number | string): Promise<void> {
  const res = await transactionFetch(`/${idOrUuid}`, { method: "DELETE" });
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

export function transactionsEndpoint(): string {
  return apiUrl(BASE_PATH);
}
