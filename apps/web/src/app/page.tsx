import { Suspense } from "react";
import { Board } from "@/components/Board";

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-5 py-10 text-gray-400">Loading the trenches…</main>}>
      <Board />
    </Suspense>
  );
}
