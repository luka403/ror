import { mainnetRpc } from "../rpc.ts";
import { sql } from "../db/client.ts";
const rpc = mainnetRpc();
const rows = await sql<{ signature: string }[]>`select signature from wa_signatures where kind is null order by slot desc limit 12`;
for (const r of rows) {
  const t = Date.now();
  const p = await rpc.call<unknown>("getTransaction", [r.signature, { encoding: "json", maxSupportedTransactionVersion: 1, commitment: "finalized" }]);
  console.log(r.signature.slice(0, 8), p === null ? "NULL(primary)" : "ok", Date.now() - t, "ms");
}
await sql.end();
