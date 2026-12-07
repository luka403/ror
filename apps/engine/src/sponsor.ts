// Fee sponsor for players (devnet). The pm-AMM faucet's SOL drip is often paused and its mUSDC
// has a global daily cap, so a fresh burner or Solflare wallet can end up unable to trade.
// POST /api/sponsor {wallet} tops it up from our own sponsor keypair: a little SOL for fees and,
// if it has none, some mUSDC. It only sends what the wallet lacks, so asking twice gives nothing.
//
// Limits: one grant per wallet per 6 h; per IP 3 an hour and 6 a day; 15 grants an hour in total, so
// a script rotating fresh keypairs (and IPs) can't drain it during judging. It stops below a SOL floor.
// Requests run one at a time so balances can't race. The IP is the proxy-appended one (see api.ts).
//
// The sponsor wallet is a house wallet (keys/devnet-sponsor.json, gitignored) and is excluded from
// /api/stats. Fund it from the authority with:
//   pnpm --filter @ror/engine exec tsx --env-file-if-exists=../../.env src/sponsor.ts --fund <sol> <musdc>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { PM_AMM_DEVNET_USDC } from "@ror/shared";

const ROOT = resolve(import.meta.dirname, "../../..");
const PATH = resolve(ROOT, "keys/devnet-sponsor.json");
const MINT = new PublicKey(PM_AMM_DEVNET_USDC);
const DECIMALS = 6;

const GRANT_SOL = 0.01; // ~ a dozen swaps incl. token-account rent
const GRANT_USDC = 15; // the order ticket defaults to 10
const NEED_SOL = 0.003; // below this the wallet gets SOL
const NEED_USDC = 10; // below this it gets mUSDC
const SPONSOR_FLOOR_SOL = 0.05;
const WALLET_COOLDOWN_MS = 6 * 3_600_000;
const IP_LIMIT_PER_HOUR = 3;
const IP_LIMIT_PER_DAY = 6;
const GLOBAL_LIMIT_PER_HOUR = 15;
const DAY_MS = 24 * 3_600_000;

export type SponsorResult =
  | { funded: true; signature: string; sol: number; usdc: number }
  | { funded: false; reason: string };

function loadSponsor(): Keypair {
  if (existsSync(PATH)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(PATH, "utf8"))));
  mkdirSync(dirname(PATH), { recursive: true });
  const kp = Keypair.generate();
  writeFileSync(PATH, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  console.log(`generated sponsor keypair ${kp.publicKey.toBase58()} -> ${PATH} (gitignored)`);
  return kp;
}

const conn = new Connection(process.env.DEVNET_RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
let sponsorKp: Keypair | null = null;
const sponsorKey = () => (sponsorKp ??= loadSponsor());

async function usdcOf(owner: PublicKey): Promise<number> {
  const accs = await conn.getParsedTokenAccountsByOwner(owner, { mint: MINT });
  return accs.value.reduce((s, a) => s + Number(a.account.data.parsed.info.tokenAmount.uiAmount ?? 0), 0);
}

const lastGrant = new Map<string, number>();
const ipHits = new Map<string, number[]>();
const allGrants: number[] = [];
let queue: Promise<unknown> = Promise.resolve();

/** Serialize grants: each one reads balances, then sends. */
export function sponsor(wallet: string, ip: string): Promise<SponsorResult> {
  const run = queue.then(() => grant(wallet, ip));
  queue = run.catch(() => undefined);
  return run;
}

async function grant(wallet: string, ip: string): Promise<SponsorResult> {
  let to: PublicKey;
  try {
    to = new PublicKey(wallet);
    if (!PublicKey.isOnCurve(to.toBytes())) return { funded: false, reason: "not a wallet address" };
  } catch {
    return { funded: false, reason: "invalid wallet address" };
  }
  const now = Date.now();
  const last = lastGrant.get(wallet);
  if (last && now - last < WALLET_COOLDOWN_MS) return { funded: false, reason: "this wallet was topped up recently" };
  const hits = (ipHits.get(ip) ?? []).filter((t) => now - t < DAY_MS);
  const hitsHour = hits.filter((t) => now - t < 3_600_000).length;
  if (hitsHour >= IP_LIMIT_PER_HOUR || hits.length >= IP_LIMIT_PER_DAY) {
    return { funded: false, reason: "too many top-ups from this network, try later" };
  }
  while (allGrants.length && now - allGrants[0]! > 3_600_000) allGrants.shift();
  if (allGrants.length >= GLOBAL_LIMIT_PER_HOUR) return { funded: false, reason: "sponsor is busy, try again in a few minutes" };

  const sp = sponsorKey();
  const [sol, usdc, spSol, spUsdc] = await Promise.all([
    conn.getBalance(to).then((l) => l / LAMPORTS_PER_SOL),
    usdcOf(to),
    conn.getBalance(sp.publicKey).then((l) => l / LAMPORTS_PER_SOL),
    usdcOf(sp.publicKey),
  ]);
  const giveSol = sol < NEED_SOL ? GRANT_SOL : 0;
  const giveUsdc = usdc < NEED_USDC && spUsdc >= GRANT_USDC ? GRANT_USDC : 0;
  if (!giveSol && !giveUsdc) {
    return { funded: false, reason: usdc < NEED_USDC ? "sponsor is out of mUSDC" : "wallet already has enough to trade" };
  }
  if (spSol - giveSol < SPONSOR_FLOOR_SOL) return { funded: false, reason: "sponsor is out of devnet SOL" };

  const tx = new Transaction();
  if (giveSol) tx.add(SystemProgram.transfer({ fromPubkey: sp.publicKey, toPubkey: to, lamports: Math.round(giveSol * LAMPORTS_PER_SOL) }));
  if (giveUsdc) {
    const src = getAssociatedTokenAddressSync(MINT, sp.publicKey);
    const dst = getAssociatedTokenAddressSync(MINT, to);
    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(sp.publicKey, dst, to, MINT),
      createTransferCheckedInstruction(src, MINT, dst, sp.publicKey, giveUsdc * 10 ** DECIMALS, DECIMALS),
    );
  }
  const signature = await sendAndConfirmTransaction(conn, tx, [sp], { commitment: "confirmed" });
  lastGrant.set(wallet, now);
  ipHits.set(ip, [...hits, now]);
  allGrants.push(now);
  console.log(`sponsor ${wallet.slice(0, 6)}… sol=${giveSol} usdc=${giveUsdc} ${signature.slice(0, 16)}…`);
  return { funded: true, signature, sol: giveSol, usdc: giveUsdc };
}

/** CLI: move SOL and mUSDC from the market authority to the sponsor wallet. */
async function fundFromAuthority(sol: number, musdc: number) {
  const { loadAuthority } = await import("./pmamm/client.ts");
  const a = loadAuthority();
  const sp = sponsorKey();
  const tx = new Transaction();
  if (sol > 0) tx.add(SystemProgram.transfer({ fromPubkey: a.kp.publicKey, toPubkey: sp.publicKey, lamports: Math.round(sol * LAMPORTS_PER_SOL) }));
  if (musdc > 0) {
    const src = getAssociatedTokenAddressSync(MINT, a.kp.publicKey);
    const dst = getAssociatedTokenAddressSync(MINT, sp.publicKey);
    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(a.kp.publicKey, dst, sp.publicKey, MINT),
      createTransferCheckedInstruction(src, MINT, dst, a.kp.publicKey, Math.round(musdc * 10 ** DECIMALS), DECIMALS),
    );
  }
  const sig = await sendAndConfirmTransaction(conn, tx, [a.kp], { commitment: "confirmed" });
  const after = await conn.getBalance(sp.publicKey);
  console.log(`funded sponsor ${sp.publicKey.toBase58()}: ${after / LAMPORTS_PER_SOL} SOL, ${await usdcOf(sp.publicKey)} mUSDC (${sig})`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const i = process.argv.indexOf("--fund");
  if (i < 0) {
    console.log(`sponsor ${sponsorKey().publicKey.toBase58()}`);
  } else {
    fundFromAuthority(Number(process.argv[i + 1] ?? 0), Number(process.argv[i + 2] ?? 0)).catch((e) => {
      console.error(e);
      process.exit(1);
    });
  }
}
