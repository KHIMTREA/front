"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navClass = (active: boolean) =>
  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
    active
      ? "bg-sky-600/20 text-sky-300"
      : "text-zinc-300 hover:bg-white/5 hover:text-white"
  }`;

export function Sidebar() {
  const pathname = usePathname();
  const isCustomerPath = pathname.startsWith("/customer");

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-800 bg-zinc-950 text-zinc-100">
      <div className="border-b border-zinc-800 px-4 py-5">
        <span className="text-lg font-semibold tracking-tight text-white">
          Stock Admin
        </span>
      </div>
      <nav className="flex flex-1 flex-col gap-1 p-3">
        <Link href="/dashboard" className={navClass(pathname === "/dashboard")}>
          <span className="opacity-80">◉</span> Dashboard
        </Link>
        <Link href="/sales" className={navClass(pathname === "/sales")}>
          <span className="opacity-80">◇</span> Sales
        </Link>
        <Link href="/category" className={navClass(pathname === "/category")}>
          <span className="opacity-80">▤</span> Category
        </Link>
        <Link href="/customer" className={navClass(isCustomerPath)}>
          <span className="opacity-80">☷</span> Customers
        </Link>
        <Link href="/product" className={navClass(pathname === "/product")}>
          <span className="opacity-80">□</span> Product
        </Link>
        <Link href="/stock" className={navClass(pathname === "/stock")}>
          <span className="opacity-80">⬥</span> Stock
        </Link>
        <Link
          href="/purchase-order"
          className={navClass(pathname === "/purchase-order")}
        >
          <span className="opacity-80">◫</span> Purchase Order
        </Link>
        <Link href="/report" className={navClass(pathname === "/report")}>
          <span className="opacity-80">▦</span> Report
        </Link>
        <details className="group pt-1">
          <summary className="cursor-pointer list-none rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-300 hover:bg-white/5 hover:text-white [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-3">
              <span className="opacity-80">▾</span> Customer
            </span>
          </summary>
          <div className="ml-4 mt-1 flex flex-col gap-0.5 border-l border-zinc-800 pl-3">
            <Link
              href="/customer/payment"
              className={navClass(pathname === "/customer/payment")}
            >
              Payment
            </Link>
            <Link
              href="/customer/supplier"
              className={navClass(pathname === "/customer/supplier")}
            >
              Supplier
            </Link>
            <Link
              href="/customer/transaction"
              className={navClass(pathname === "/customer/transaction")}
            >
              Transaction
            </Link>
          </div>
        </details>
      </nav>
    </aside>
  );
}
