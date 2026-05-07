/**
 * Spring Boot integration:
 * - Leave NEXT_PUBLIC_API_URL unset in dev: requests use same-origin `/api/...`
 *   and Next.js rewrites forward to SPRING_BOOT_API_URL (see next.config.ts).
 * - Set NEXT_PUBLIC_API_URL in production (or when calling the backend directly):
 *   configure CORS on Spring (e.g. allow your Next origin for `/api/**`).
 */

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
}

/** Build an absolute or same-origin path for the API. */
export function apiUrl(path: string): string {
  const base = getApiBaseUrl();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${normalized}` : normalized;
}

export async function apiFetch(
  path: string,
  init?: RequestInit
): Promise<Response> {
  const url = apiUrl(path);
  const headers = new Headers(init?.headers);
  if (
    init?.body != null &&
    typeof init.body === "string" &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(url, { ...init, headers });
}
