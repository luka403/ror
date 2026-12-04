// Fingerprint of pump's Global account, committed in every M1 spec. If pump changes its global
// config (fees, withdraw_authority, ...) mid-week, the fingerprint changes and the generator pauses.
import { PUMP_GLOBAL, sha256Hex } from "@ror/shared";
import type { Rpc } from "../rpc.ts";

export async function globalFingerprint(rpc: Rpc): Promise<string> {
  const res = await rpc.call<{ value: { data: [string, string] } | null }>("getAccountInfo", [
    PUMP_GLOBAL,
    { encoding: "base64", commitment: "finalized" },
  ]);
  if (!res.value) throw new Error("pump Global account not found");
  return sha256Hex(Buffer.from(res.value.data[0], "base64"));
}
