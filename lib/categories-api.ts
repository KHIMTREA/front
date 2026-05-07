/**
 * Expected REST shape based on your Spring controller:
 *
 * POST   /api/v1/category                 body: CategoryRequest
 * GET    /api/v1/category/{uuid}        returns CategoryResponse
 * PATCH  /api/v1/category/{uuid}        body: CategoryRequestUpdate
 * DELETE /api/v1/category/{uuid}
 *
 * GET /api/v1/category?pageNumber=0&pageSize=25 returns Page<CategoryResponse>
 */

import { apiFetch, apiUrl } from "@/lib/api";
import type { Category, CategoryInput } from "@/types/category";

const BASE_PATH = "/api/v1/category";

export type SpringPage<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
};

export type ListCategoriesParams = {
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

function normalizePageResponse(
  data: unknown,
  fallbackPage: number,
  fallbackSize: number
): { items: Category[]; totalPages: number; totalElements: number; page: number; size: number } {
  if (Array.isArray(data)) {
    return {
      items: data as Category[],
      totalPages: 1,
      totalElements: data.length,
      page: fallbackPage,
      size: fallbackSize,
    };
  }
  const p = data as Partial<SpringPage<Category>> & Record<string, unknown>;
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
      items: p.content,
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

export async function listCategories(
  params: ListCategoriesParams = {}
): Promise<{
  items: Category[];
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

export async function getCategoryByUuid(uuid: string): Promise<Category> {
  const res = await apiFetch(`${BASE_PATH}/${uuid}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Category>;
}

export async function createCategory(body: CategoryInput): Promise<void> {
  const res = await apiFetch(BASE_PATH, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  // Your controller returns void, so body is usually empty.
}

export async function updateCategory(
  uuid: string,
  body: CategoryInput
): Promise<Category> {
  const res = await apiFetch(`${BASE_PATH}/${uuid}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<Category>;
}

export async function deleteCategory(uuid: string): Promise<void> {
  const res = await apiFetch(`${BASE_PATH}/${uuid}`, { method: "DELETE" });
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
export function categoriesEndpoint(): string {
  return apiUrl(BASE_PATH);
}
