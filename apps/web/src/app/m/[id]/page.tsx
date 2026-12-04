import { Suspense } from "react";
import { MarketPage } from "@/components/MarketPage";

async function Market({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MarketPage id={id} />;
}

export default function Page({ params }: PageProps<"/m/[id]">) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-5 py-10 text-gray-400">Loading market…</main>}>
      <Market params={params} />
    </Suspense>
  );
}
