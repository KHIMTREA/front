import Link from "next/link";
import { ApiStatus } from "@/components/ApiStatus";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex w-full max-w-3xl flex-1 flex-col items-stretch gap-10 px-6 py-16 sm:px-16">
        <div className="flex flex-col gap-4 text-center sm:text-left">
          <h1 className="text-3xl font-semibold leading-10 tracking-tight text-black dark:text-zinc-50">
            Stock management
          </h1>
          <p className="max-w-xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            This app calls your Spring Boot API. In development, requests to{" "}
            <code className="rounded bg-zinc-200/80 px-1.5 py-0.5 text-sm dark:bg-zinc-800">
              /api/*
            </code>{" "}
            are proxied to{" "}
            <code className="rounded bg-zinc-200/80 px-1.5 py-0.5 text-sm dark:bg-zinc-800">
              SPRING_BOOT_API_URL
            </code>{" "}
            (see <code className="text-sm">next.config.ts</code> and{" "}
            <code className="text-sm">.env.example</code>).
          </p>
          <p>
            <Link
              href="/dashboard"
              className="font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              Open admin dashboard
            </Link>{" "}
            ·{" "}
            <Link
              href="/category"
              className="font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              Categories
            </Link>
          </p>
        </div>
        <ApiStatus />
      </main>
    </div>
  );
}
