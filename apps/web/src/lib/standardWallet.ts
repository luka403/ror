// Wallet Standard bridge: discover browser wallets (Solflare first) and expose one as an
// Anchor-compatible signer for pm-AMM. DEVNET ONLY: the signer refuses any chain but solana:devnet.
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { Connection, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { SolanaSignTransaction, type SolanaSignTransactionFeature } from "@solana/wallet-standard-features";
import type { Wallet, WalletAccount, WalletWithFeatures } from "@wallet-standard/base";
import {
  StandardConnect,
  type StandardConnectFeature,
  type StandardDisconnectFeature,
  type StandardEventsFeature,
} from "@wallet-standard/features";
import { DEVNET } from "./burner";

export const DEVNET_CHAIN = "solana:devnet";
export const SOLFLARE_URL = "https://solflare.com";

export type SolanaWallet = WalletWithFeatures<
  StandardConnectFeature & SolanaSignTransactionFeature & Partial<StandardDisconnectFeature & StandardEventsFeature>
>;

type AnchorWallet = ConstructorParameters<typeof AnchorProvider>[1];

/** A wallet we can use: it speaks Solana, can connect, and can sign (we send through our own devnet RPC). */
export function isSolanaWallet(w: Wallet): w is SolanaWallet {
  return StandardConnect in w.features && SolanaSignTransaction in w.features && w.chains.some((c) => c.startsWith("solana:"));
}

export const isSolflare = (w: Wallet) => w.name.toLowerCase().includes("solflare");

/** Solflare first, then the rest in discovery order. */
export function sortWallets<W extends Wallet>(wallets: readonly W[]): W[] {
  return [...wallets].sort((a, b) => Number(isSolflare(b)) - Number(isSolflare(a)));
}

export const onDevnet = (account: WalletAccount | null) => !!account?.chains.includes(DEVNET_CHAIN);

/** Wallet errors (rejected popup, locked extension) as one short line. */
export function walletErrorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/reject|denied|cancel|declin/i.test(msg)) return "Request rejected in the wallet";
  return msg.split("\n")[0]!.slice(0, 120) || "Wallet error";
}

/**
 * Anchor wallet whose signing goes through `solana:signTransaction` (variadic: many inputs = sign all).
 * `getAccount` returns the wallet's current account, so a cluster switch after the client was built
 * still blocks signing.
 */
export function standardAnchorWallet(wallet: SolanaWallet, address: string, getAccount: () => WalletAccount | null): AnchorWallet {
  const publicKey = new PublicKey(address);

  const signAll = async <T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> => {
    const account = getAccount();
    if (!account || account.address !== address) throw new Error("Wallet account changed; reconnect to sign");
    if (!onDevnet(account)) throw new Error("Wallet is not on Solana devnet. Switch it to devnet to sign.");
    const feature = wallet.features[SolanaSignTransaction];
    const inputs = txs.map((tx) => {
      const version = "version" in tx ? tx.version : "legacy";
      if (!feature.supportedTransactionVersions.includes(version)) throw new Error(`${wallet.name} cannot sign ${version} transactions`);
      // Legacy txs may carry partial signatures from extra signers, so don't require the rest yet.
      const transaction = "version" in tx ? tx.serialize() : new Uint8Array(tx.serialize({ requireAllSignatures: false, verifySignatures: false }));
      return { account, chain: DEVNET_CHAIN, transaction } as const;
    });
    const outputs = await feature.signTransaction(...inputs);
    if (outputs.length !== txs.length) throw new Error(`${wallet.name} returned ${outputs.length} of ${txs.length} signed transactions`);
    return outputs.map(({ signedTransaction }, i) =>
      ("version" in txs[i]! ? VersionedTransaction.deserialize(signedTransaction) : Transaction.from(signedTransaction)) as T,
    );
  };

  return {
    publicKey,
    signTransaction: async <T extends Transaction | VersionedTransaction>(tx: T) => (await signAll([tx]))[0]!,
    signAllTransactions: signAll,
  };
}

/** Same construction as `createBurnerClient`, with the Wallet Standard signer instead of a keypair. */
export function createStandardClient(connection: Connection, wallet: AnchorWallet): PmAmmClient {
  const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
  return PmAmmClient.fromProvider(provider, DEVNET.programId, DEVNET.usdcMint);
}
