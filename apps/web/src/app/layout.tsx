import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { WalletProvider } from "@/lib/wallet";
import { Header } from "@/components/Header";
import { SITE_URL } from "@/lib/share";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Rug or Run",
  description: "Prediction markets on the Solana memecoin trenches, created and resolved from on-chain data.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white font-sans text-ink antialiased">
        <WalletProvider>
          <Suspense fallback={<div className="h-14 border-b border-line bg-white" />}>
            <Header />
          </Suspense>
          {children}
          <footer className="mt-10 border-t border-line px-6 py-8 text-center text-xs text-gray-400">
            Devnet play money (mUSDC). Markets run on pm-AMM; every outcome is recomputable from public Solana RPC.
          </footer>
        </WalletProvider>
      </body>
    </html>
  );
}
