// Spike 1 (PLAN §9, Thu): full pm-AMM lifecycle on devnet with OUR market id and a spec memo.
//
//   create (initializeMarket + seed + Memo "ror:v1:spec:<sha>") -> player swap -> wait end_ts
//   -> resolve -> player claimWinnings -> authority claimLpResiduals + claimWinnings (LP sweep)
//
// Logs compute units, tx fees and SOL spent per step so we can budget market creation.
// Devnet only. Keypairs live in ./keys (gitignored); secret keys are never printed.
//
// Run: pnpm spike:pmamm            (full run, ~6 min because pm-AMM's minimum duration is 300 s)
//      pnpm spike:pmamm --resume <marketPda>   (skip create/swap, continue an existing market)
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  TransactionInstruction,
  ComputeBudgetProgram,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import type { PmAmmClient as PmAmmClientT } from "@pm-amm/sdk";
import {
  PM_AMM_PROGRAM_ID,
  PM_AMM_DEVNET_USDC,
  PM_AMM_DEVNET_FAUCET,
  PM_AMM_DEVNET_APP,
  MEMO_PROGRAM_ID,
  countEventsSpec,
  specHash,
  marketIdFromSpecHash,
  memo,
  PUMP_PROGRAM_ID,
  PUMP_AMM_PROGRAM_ID,
  PUMP_WITHDRAW_AUTHORITY,
  PUMP_IDL_COMMIT,
} from "@ror/shared";

// @anchor-lang/core is CJS; the SDK's ESM build breaks on its named BN import under Node,
// so load the CJS builds (documented gotcha in pm-AMM HACKATHON.md §6).
const require = createRequire(import.meta.url);
const { PmAmmClient } = require("@pm-amm/sdk") as typeof import("@pm-amm/sdk");
const math = require("@pm-amm/sdk/math") as typeof import("@pm-amm/sdk/math");
const { AnchorProvider, Wallet } = require("@anchor-lang/core") as typeof import("@anchor-lang/core");

const RPC = process.env.DEVNET_RPC_URL ?? "https://api.devnet.solana.com";
const ROOT = resolve(import.meta.dirname, "../../..");
const AUTH_PATH = resolve(ROOT, process.env.DEVNET_KEYPAIR_PATH ?? "keys/devnet-authority.json");
const PLAYER_PATH = resolve(ROOT, "keys/devnet-player.json");
const OUT_DIR = resolve(ROOT, "data/spikes");

const DURATION_SECS = 300; // on-chain minimum
const SEED_USDC = 50;
const P0_BPS = 6000;
const PLAYER_BUY_USDC = 10;

const conn = new Connection(RPC, "confirmed");
const programId = new PublicKey(PM_AMM_PROGRAM_ID);
const usdcMint = new PublicKey(PM_AMM_DEVNET_USDC);

type StepLog = { step: string; signature: string; cu: number | null; feeLamports: number | null; payerSolDelta: number | null };
const steps: StepLog[] = [];

function loadOrCreateKeypair(path: string): Keypair {
  if (existsSync(path)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
  mkdirSync(dirname(path), { recursive: true });
  const kp = Keypair.generate();
  writeFileSync(path, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  console.log(`generated devnet keypair ${kp.publicKey.toBase58()} -> ${path} (gitignored)`);
  return kp;
}

function clientFor(kp: Keypair): PmAmmClientT {
  const provider = new AnchorProvider(conn, new Wallet(kp), { commitment: "confirmed" });
  return PmAmmClient.fromProvider(provider, programId, usdcMint);
}

async function faucet(wallet: PublicKey, role?: "player") {
  const res = await fetch(PM_AMM_DEVNET_FAUCET, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(role ? { wallet: wallet.toBase58(), role } : { wallet: wallet.toBase58() }),
  });
  const body = await res.text();
  console.log(`faucet ${wallet.toBase58().slice(0, 6)}… ${res.status} ${body.slice(0, 200)}`);
  return res.ok;
}

async function ensureSol(kp: Keypair, minSol: number) {
  const bal = (await conn.getBalance(kp.publicKey)) / LAMPORTS_PER_SOL;
  if (bal >= minSol) return bal;
  console.log(`${kp.publicKey.toBase58().slice(0, 6)}… has ${bal} SOL < ${minSol}; requesting devnet airdrop`);
  try {
    const sig = await conn.requestAirdrop(kp.publicKey, 1 * LAMPORTS_PER_SOL);
    await conn.confirmTransaction(sig, "confirmed");
  } catch (e) {
    console.log(`airdrop failed: ${(e as Error).message.slice(0, 160)}`);
  }
  const after = (await conn.getBalance(kp.publicKey)) / LAMPORTS_PER_SOL;
  if (after < minSol) {
    throw new Error(
      `Need ≥${minSol} devnet SOL on ${kp.publicKey.toBase58()}. Fund it at https://faucet.solana.com (devnet) and rerun.`,
    );
  }
  return after;
}

/**
 * Top up a player wallet from the authority. The pm-AMM faucet's SOL drip is skipped when its
 * reserve is low ("solSkipped":"reserve"), so players can't rely on it; the app will need the
 * same sponsor path for burner wallets.
 */
async function sponsorSol(from: Keypair, to: PublicKey, minSol: number, topUpSol: number) {
  const bal = (await conn.getBalance(to)) / LAMPORTS_PER_SOL;
  if (bal >= minSol) return;
  const tx = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: from.publicKey, toPubkey: to, lamports: Math.round(topUpSol * LAMPORTS_PER_SOL) }),
  );
  const sig = await sendAndConfirmTransaction(conn, tx, [from], { commitment: "confirmed" });
  console.log(`sponsored ${topUpSol} SOL -> ${to.toBase58().slice(0, 6)}… (${sig.slice(0, 16)}…)`);
}

async function usdcBalance(owner: PublicKey): Promise<number> {
  const accs = await conn.getParsedTokenAccountsByOwner(owner, { mint: usdcMint });
  return accs.value.reduce((s, a) => s + Number(a.account.data.parsed.info.tokenAmount.uiAmount ?? 0), 0);
}

async function record(step: string, signature: string, payer: PublicKey) {
  const tx = await conn.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  const idx = tx?.transaction.message.staticAccountKeys.findIndex((k) => k.equals(payer)) ?? -1;
  const delta = tx && idx >= 0 ? (tx.meta!.postBalances[idx]! - tx.meta!.preBalances[idx]!) / LAMPORTS_PER_SOL : null;
  const entry = {
    step,
    signature,
    cu: tx?.meta?.computeUnitsConsumed ?? null,
    feeLamports: tx?.meta?.fee ?? null,
    payerSolDelta: delta,
  };
  steps.push(entry);
  console.log(`✓ ${step.padEnd(22)} cu=${entry.cu} fee=${entry.feeLamports} solΔ=${delta} https://solscan.io/tx/${signature}?cluster=devnet`);
}

function memoIx(text: string, signer: PublicKey) {
  return new TransactionInstruction({
    programId: new PublicKey(MEMO_PROGRAM_ID),
    keys: [{ pubkey: signer, isSigner: true, isWritable: false }],
    data: Buffer.from(text, "utf8"),
  });
}

function buildSpikeSpec(startMs: number) {
  const start = new Date(Math.ceil(startMs / 1000) * 1000);
  const end = new Date(start.getTime() + DURATION_SECS * 1000);
  // Shaped like a real M1 spec so the schema gets exercised; the window is just 5 min.
  return countEventsSpec.parse({
    v: 1,
    template: "count_events",
    title: "SPIKE: more than 2.5 pump.fun graduations in the next 5 minutes?",
    shortName: "ROR spike: >2.5 grads / 5m",
    universe: {
      type: "pump_program_mints",
      programs: { pump: PUMP_PROGRAM_ID, pumpAmm: PUMP_AMM_PROGRAM_ID },
      idlCommit: PUMP_IDL_COMMIT,
      globalFingerprint: "spike",
      quoteMints: ["SOL", "USDC"],
      excludeMayhem: true,
    },
    metric: { event: "CompletePumpAmmMigrationEvent", enumerateVia: PUMP_WITHDRAW_AUTHORITY, dedupe: "mint" },
    aggregate: "count",
    window: { start: start.toISOString(), end: end.toISOString(), slotRule: "first_slot_blockTime_gte" },
    trading: { endTs: end.toISOString() },
    resolve: { op: ">", line: 2.5, tie: "NO", fallback: "NO", after: "end+0s" },
    pricing: { model: "spike", p0: P0_BPS / 10_000 },
    seed: { usdc: SEED_USDC },
    createdBy: { generator: "spike", ai: null },
  });
}

function marketPrice(m: NonNullable<Awaited<ReturnType<PmAmmClientT["fetchMarket"]>>>) {
  const now = Math.floor(Date.now() / 1000);
  const lEff = math.i80f48ToNumber(m.lZero) * Math.sqrt(Math.max(m.endTs.toNumber() - now, 1));
  return {
    lEff,
    x: math.i80f48ToNumber(m.reserveYes),
    y: math.i80f48ToNumber(m.reserveNo),
    price: math.priceFromReserves(math.i80f48ToNumber(m.reserveYes), math.i80f48ToNumber(m.reserveNo), lEff),
  };
}

async function createMarket(authority: Keypair, auth: PmAmmClientT) {
  const spec = buildSpikeSpec(Date.now() + 5_000);
  const hash = specHash(spec);
  const marketId = marketIdFromSpecHash(hash);
  const market = auth.marketPda(marketId);
  const endTs = Math.floor(new Date(spec.trading.endTs).getTime() / 1000);
  console.log(`spec ${hash}\nmarketId ${marketId}  pda ${market.toBase58()}  endTs ${spec.trading.endTs}`);

  // One tx: CU budget + initializeMarket + depositLiquidity + Memo(spec hash).
  // Mirrors send.createMarket but with a deterministic id (send.createMarket picks a random one).
  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
    await auth.ix.initializeMarket({
      authority: authority.publicKey,
      marketId,
      endTs,
      name: spec.shortName,
      initialPriceBps: P0_BPS,
    }),
    await auth.ix.depositLiquidity({ signer: authority.publicKey, market, amount: SEED_USDC * 1_000_000 }),
    memoIx(memo.spec(hash), authority.publicKey),
  ];
  const sig = await auth.sendIxs(ixs);
  await record("create+seed+memo", sig, authority.publicKey);
  writeFileSync(resolve(OUT_DIR, `spec-${hash.slice(0, 12)}.json`), JSON.stringify(spec, null, 2));
  return { market, marketId, hash };
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const authority = loadOrCreateKeypair(AUTH_PATH);
  const player = loadOrCreateKeypair(PLAYER_PATH);
  const auth = clientFor(authority);
  const ply = clientFor(player);
  console.log(`authority ${authority.publicKey.toBase58()}\nplayer    ${player.publicKey.toBase58()}`);

  const resumeIdx = process.argv.indexOf("--resume");
  let market: PublicKey;
  let marketId: number | null = null;

  const solStart = await conn.getBalance(authority.publicKey);

  if (resumeIdx > 0) {
    market = new PublicKey(process.argv[resumeIdx + 1]!);
  } else {
    // Funding. Faucet gives 1,000 mUSDC/claim/hour; "player" role also drips 0.02 SOL.
    if ((await usdcBalance(authority.publicKey)) < SEED_USDC) await faucet(authority.publicKey);
    if ((await usdcBalance(player.publicKey)) < PLAYER_BUY_USDC) await faucet(player.publicKey, "player");
    await ensureSol(authority, 0.08);
    await sponsorSol(authority, player.publicKey, 0.01, 0.02);
    console.log(`authority mUSDC=${await usdcBalance(authority.publicKey)}  player mUSDC=${await usdcBalance(player.publicKey)}`);

    const created = await createMarket(authority, auth);
    market = created.market;
    marketId = created.marketId;

    const m0 = await auth.fetchMarket(market);
    const p0 = marketPrice(m0!);
    console.log(`after create: price=${p0.price.toFixed(4)} lEff=${p0.lEff.toFixed(2)}  app: ${PM_AMM_DEVNET_APP}/market/${marketId}`);

    // Player buys YES with fee-aware min output (estimateSwapOutput is fee-unaware).
    const amountIn = PLAYER_BUY_USDC * 1_000_000;
    const est = math.estimateSwapOutput(p0.x, p0.y, p0.lEff, amountIn * 0.98, "yes");
    const minOut = Math.floor(est.output * 0.97);
    const swapSig = await ply.send.swap(market, "usdcToYes", amountIn, minOut);
    await record("player swap 10→YES", swapSig, player.publicKey);
    const m1 = await auth.fetchMarket(market);
    console.log(`after swap: price=${marketPrice(m1!).price.toFixed(4)} (est priceAfter ${est.priceAfter.toFixed(4)})`);
  }

  const m = await auth.fetchMarket(market);
  if (!m) throw new Error("market not found");
  const endTs = m.endTs.toNumber();

  // Swaps must fail at/after end_ts; resolve must fail before it. Wait, then retry resolve
  // until the cluster clock passes end_ts (devnet clock can lag wall time by a few seconds).
  const waitMs = Math.max(0, (endTs + 3) * 1000 - Date.now());
  console.log(`waiting ${Math.round(waitMs / 1000)}s for end_ts ${new Date(endTs * 1000).toISOString()} …`);
  await new Promise((r) => setTimeout(r, waitMs));

  if (!m.resolved) {
    // Check the "no trading after close" guarantee before resolving.
    try {
      await ply.send.swap(market, "usdcToNo", 1_000_000, 0);
      console.log("!! swap after end_ts SUCCEEDED (unexpected)");
    } catch (e) {
      console.log(`✓ swap after end_ts rejected: ${(e as Error).message.split("\n")[0]?.slice(0, 140)}`);
    }
    for (let i = 0; ; i++) {
      try {
        const sig = await auth.send.resolveMarket(market, "yes");
        await record("resolve YES", sig, authority.publicKey);
        break;
      } catch (e) {
        if (i >= 12) throw e;
        console.log(`resolve not yet accepted (${(e as Error).message.split("\n")[0]?.slice(0, 100)}), retrying in 5s`);
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }

  const playerBefore = await usdcBalance(player.publicKey);
  await record("player claimWinnings", await ply.send.claimWinnings(market), player.publicKey);
  const playerAfter = await usdcBalance(player.publicKey);
  console.log(`player mUSDC ${playerBefore} -> ${playerAfter} (+${(playerAfter - playerBefore).toFixed(6)})`);

  const authBefore = await usdcBalance(authority.publicKey);
  try {
    await record("LP claimLpResiduals", await auth.send.claimLpResiduals(market), authority.publicKey);
  } catch (e) {
    console.log(`claimLpResiduals: ${(e as Error).message.split("\n")[0]?.slice(0, 140)}`);
  }
  try {
    await record("LP claimWinnings", await auth.send.claimWinnings(market), authority.publicKey);
  } catch (e) {
    console.log(`LP claimWinnings: ${(e as Error).message.split("\n")[0]?.slice(0, 140)}`);
  }
  const authAfter = await usdcBalance(authority.publicKey);
  console.log(`authority mUSDC ${authBefore} -> ${authAfter} (+${(authAfter - authBefore).toFixed(6)}; seed was ${SEED_USDC})`);

  const solEnd = await conn.getBalance(authority.publicKey);
  const summary = {
    ranAt: new Date().toISOString(),
    market: market.toBase58(),
    marketId,
    authority: authority.publicKey.toBase58(),
    player: player.publicKey.toBase58(),
    authoritySolSpent: (solStart - solEnd) / LAMPORTS_PER_SOL,
    lpRecoveredUsdc: authAfter - authBefore,
    playerPayoutUsdc: playerAfter - playerBefore,
    steps,
  };
  writeFileSync(resolve(OUT_DIR, `pmamm-lifecycle-${market.toBase58().slice(0, 8)}.json`), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ authoritySolSpent: summary.authoritySolSpent, steps: steps.map((s) => [s.step, s.cu]) }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
