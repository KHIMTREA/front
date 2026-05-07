import { apiUrl } from "@/lib/api";

/** Tries Spring Boot Actuator health; safe to remove or point at your own endpoint. */
export async function ApiStatus() {
  const healthUrl = apiUrl("/api/actuator/health");
  let detail = "Not checked";
  let tone: "ok" | "warn" | "err" = "warn";

  try {
    const res = await fetch(healthUrl, { cache: "no-store" });
    if (res.ok) {
      tone = "ok";
      detail = `${res.status} — actuator reachable`;
    } else if (res.status === 404) {
      tone = "warn";
      detail = `${res.status} — no /actuator/health (add spring-boot-starter-actuator or change ApiStatus.tsx)`;
    } else {
      tone = "err";
      detail = `${res.status} ${res.statusText}`;
    }
  } catch (e) {
    tone = "err";
    detail = e instanceof Error ? e.message : "Request failed";
  }

  const color =
    tone === "ok"
      ? "text-emerald-700 dark:text-emerald-400"
      : tone === "warn"
        ? "text-amber-800 dark:text-amber-300"
        : "text-red-700 dark:text-red-400";

  return (
    <section className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left text-sm dark:border-zinc-800 dark:bg-zinc-950">
      <h2 className="mb-2 font-semibold text-zinc-900 dark:text-zinc-100">
        Spring Boot API
      </h2>
      <p className="mb-1 text-zinc-600 dark:text-zinc-400">
        <span className="font-medium text-zinc-800 dark:text-zinc-200">
          Request URL:
        </span>{" "}
        <code className="rounded bg-zinc-200/80 px-1.5 py-0.5 text-xs dark:bg-zinc-800">
          {healthUrl}
        </code>
      </p>
      <p className={color}>
        <span className="font-medium text-zinc-800 dark:text-zinc-200">
          Status:
        </span>{" "}
        {detail}
      </p>
    </section>
  );
}
