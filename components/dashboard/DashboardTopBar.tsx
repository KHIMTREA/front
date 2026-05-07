"use client";

import Link from "next/link";

type DashboardTopBarProps = {
  title: string;
  filterSlot?: React.ReactNode;
  searchSlot?: React.ReactNode;
};

export function DashboardTopBar({
  title,
  filterSlot,
  searchSlot,
}: DashboardTopBarProps) {
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
      <Link
        href="/dashboard"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
        aria-label="Back to dashboard"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
      </Link>
      <h1 className="min-w-0 flex-1 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
        {title}
      </h1>
      {filterSlot}
      {searchSlot}
    </header>
  );
}
