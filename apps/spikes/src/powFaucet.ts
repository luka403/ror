// Devnet SOL from the proof-of-work faucet (program PoWSNH2hEZogtCg1Zgm51FnkmJperzYDgPK4fvs8taL,
// the one the `devnet-pow` CLI uses), reimplemented in Node so we don't need a Rust toolchain.
//
// How it works (from the program source): grind a keypair whose base58 pubkey starts with
// `difficulty` 'A's, then call `airdrop` signed by that keypair; the faucet pays `amount` lamports
// to the fee payer. The payer needs a little SOL up front for the fee + a receipt account.
//
//   pnpm --filter @ror/spikes pow list
//   pnpm --filter @ror/spikes pow mine <targetSol> [keypairPath]
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { availableParallelism } from "node:os";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import bs58 from "bs58";

const PROGRAM = new PublicKey("PoWSNH2hEZogtCg1Zgm51FnkmJperzYDgPK4fvs8taL");
const RPC = process.env.DEVNET_RPC_URL ?? "https://api.devnet.solana.com";

type Faucet = { spec: PublicKey; source: PublicKey; difficulty: number; amount: number; balance: number };

async function listFaucets(conn: Connection): Promise<Faucet[]> {
  const accs = await conn.getProgramAccounts(PROGRAM, { filters: [{ dataSize: 17 }] });
  const out: Faucet[] = [];
  for (const { pubkey, account } of accs) {
    const d = account.data;
    const difficulty = d.readUInt8(8);
    const amount = Number(d.readBigUInt64LE(9));
    const [source] = PublicKey.findProgramAddressSync([Buffer.from("source"), pubkey.toBuffer()], PROGRAM);
    out.push({ spec: pubkey, source, difficulty, amount, balance: 0 });
  }
  const bals = await conn.getMultipleAccountsInfo(out.map((f) => f.source));
  bals.forEach((a, i) => (out[i]!.balance = a?.lamports ?? 0));
  return out.sort((a, b) => a.difficulty - b.difficulty || b.amount - a.amount);
}

function anchorDisc(name: string) {
  return createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
}

function airdropIx(payer: PublicKey, signer: PublicKey, f: Faucet) {
  const [receipt] = PublicKey.findProgramAddressSync(
    [Buffer.from("receipt"), signer.toBuffer(), Buffer.from([f.difficulty])],
    PROGRAM,
  );
  return new TransactionInstruction({
    programId: PROGRAM,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: signer, isSigner: true, isWritable: false },
      { pubkey: receipt, isSigner: false, isWritable: true },
      { pubkey: f.spec, isSigner: false, isWritable: false },
      { pubkey: f.source, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: anchorDisc("airdrop"),
  });
}

// ---- worker: grind keypairs with N leading 'A's ----
if (!isMainThread) {
  const { difficulty } = workerData as { difficulty: number };
  const prefix = "A".repeat(difficulty);
  for (;;) {
    const kp = Keypair.generate();
    if (bs58.encode(kp.publicKey.toBytes()).startsWith(prefix)) parentPort!.postMessage(Array.from(kp.secretKey));
  }
}

async function main() {
  const conn = new Connection(RPC, "confirmed");
  const cmd = process.argv[2] ?? "list";
  const faucets = await listFaucets(conn);
  if (cmd === "list") {
    for (const f of faucets)
      console.log(`d=${f.difficulty} reward=${f.amount / LAMPORTS_PER_SOL} balance=${(f.balance / LAMPORTS_PER_SOL).toFixed(3)} source=${f.source.toBase58()}`);
    return;
  }
  const target = Number(process.argv[3] ?? 1) * LAMPORTS_PER_SOL;
  const path = resolve(import.meta.dirname, "../../..", process.argv[4] ?? "keys/devnet-authority.json");
  const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
  const usable = faucets.filter((f) => f.balance >= f.amount && f.amount >= 1_000_000);
  if (!usable.length) throw new Error("no funded PoW faucets");
  const difficulty = Math.min(...usable.map((f) => f.difficulty));
  const start = await conn.getBalance(payer.publicKey);
  console.log(`payer ${payer.publicKey.toBase58()} has ${start / LAMPORTS_PER_SOL} SOL; mining d=${difficulty} until +${target / LAMPORTS_PER_SOL} SOL`);
  if (start < 3_000_000) console.log("warning: payer has <0.003 SOL; the first claim needs a little SOL for fee + receipt rent");

  let got = 0;
  const workers = Array.from({ length: Math.max(1, availableParallelism() - 1) }, () => new Worker(new URL(import.meta.url), { workerData: { difficulty }, execArgv: process.execArgv }));
  const done = new Promise<void>((resolveDone) => {
    for (const w of workers)
      w.on("message", async (secret: number[]) => {
        if (got >= target) return;
        const signer = Keypair.fromSecretKey(Uint8Array.from(secret));
        const prefixLen = bs58.encode(signer.publicKey.toBytes()).match(/^A*/)![0].length;
        // One claim per difficulty level per signer; take the best-paying faucet at each level we qualify for.
        const byLevel = new Map<number, Faucet>();
        for (const f of usable) if (f.difficulty <= prefixLen && (byLevel.get(f.difficulty)?.amount ?? 0) < f.amount) byLevel.set(f.difficulty, f);
        for (const f of byLevel.values()) {
          try {
            const sig = await sendAndConfirmTransaction(conn, new Transaction().add(airdropIx(payer.publicKey, signer.publicKey, f)), [payer, signer]);
            got += f.amount;
            console.log(`+${f.amount / LAMPORTS_PER_SOL} SOL (d=${f.difficulty}) total ${(got / LAMPORTS_PER_SOL).toFixed(3)} ${sig.slice(0, 12)}…`);
          } catch (e) {
            console.log(`claim failed: ${(e as Error).message.split("\n")[0]?.slice(0, 120)}`);
          }
        }
        if (got >= target) resolveDone();
      });
  });
  await done;
  await Promise.all(workers.map((w) => w.terminate()));
  console.log(`payer balance now ${(await conn.getBalance(payer.publicKey)) / LAMPORTS_PER_SOL} SOL`);
}

if (isMainThread) main().catch((e) => { console.error(e); process.exit(1); });
