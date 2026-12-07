import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-16">
      <p className="text-sm font-semibold text-gray-400">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">This page doesn't exist</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-gray-500">
        That market id isn't on the board. It may be a bad link, or the market was never listed.
      </p>
      <Link href="/" className="mt-6 inline-block rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">
        Back to markets
      </Link>
    </main>
  );
}
