/**
 * Parse Spring/Jackson-style values into a Date for display in the user's local timezone.
 * Handles ISO strings, epoch numbers, and LocalDateTime-as-array [y, m, d, h, min, s, nano?].
 */
export function parseFlexibleDateTime(value: unknown): Date | null {
  if (value == null) return null;

  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof value === "string") {
    const s = value.trim();
    if (!s) return null;
    const isoish = normalizePostgresLocalTimestamp(s);
    const d = new Date(isoish);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (Array.isArray(value) && value.length >= 6) {
    const y = Number(value[0]);
    const m = Number(value[1]);
    const day = Number(value[2]);
    const h = Number(value[3]);
    const min = Number(value[4]);
    const sec = Number(value[5]);
    if (![y, m, day, h, min, sec].every((n) => Number.isFinite(n))) return null;
    const d = new Date(y, m - 1, day, h, min, sec);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    const y = pickFinite(o.year ?? o.y);
    const m = pickFinite(o.month ?? o.monthValue ?? o.m);
    const day = pickFinite(o.day ?? o.dayOfMonth ?? o.d);
    const h = pickFinite(o.hour ?? o.h ?? 0);
    const min = pickFinite(o.minute ?? o.min ?? o.minuteOfHour ?? 0);
    const sec = pickFinite(o.second ?? o.sec ?? o.secondOfMinute ?? 0);
    if (y != null && m != null && day != null) {
      const d = new Date(y, m - 1, day, h ?? 0, min ?? 0, sec ?? 0);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  return null;
}

/** `timestamp without time zone` often serializes as `YYYY-MM-DD HH:mm:ss[.fraction]`. */
function normalizePostgresLocalTimestamp(s: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) {
    let x = s.replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:)/, "$1T$2");
    x = x.replace(/(\.\d{3})\d+$/, "$1");
    return x;
  }
  return s;
}

function pickFinite(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

/** Renders a backend datetime as the user's local date + time (locale-aware). */
export function formatLocalDateTime(value: unknown): string {
  const d = parseFlexibleDateTime(value);
  if (!d) return "—";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}
