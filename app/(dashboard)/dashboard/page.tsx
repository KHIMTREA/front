import Link from "next/link";

export default function DashboardHomePage() {
  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        Dashboard
      </h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Choose a section from the sidebar. For categories, open{" "}
        <Link
          href="/category"
          className="font-medium text-sky-600 hover:underline dark:text-sky-400"
        >
          Category
        </Link>
        .
      </p>
    </div>
  );
}
