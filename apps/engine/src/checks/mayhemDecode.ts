// Check: our BondingCurve decoder's creator/is_mayhem vs PumpPortal's create messages.
import { mainnetRpc } from "../rpc.ts";
import { fetchBondingCurves } from "../pump/graduations.ts";
import { sql } from "../db/client.ts";

const rows = await sql<{ mint: string; bonding_curve: string; is_mayhem: boolean; creator: string }[]>`
  select mint, bonding_curve, is_mayhem, creator from pp_creates where pool = 'pump' and bonding_curve is not null order by received_at desc limit 60`;
const curves = await fetchBondingCurves(mainnetRpc(), rows.map((r) => r.bonding_curve));
let agreeMayhem = 0, agreeCreator = 0, missing = 0;
for (const r of rows) {
  const bc = curves.get(r.bonding_curve);
  if (!bc) { missing++; continue; }
  if (bc.isMayhem === r.is_mayhem) agreeMayhem++;
  if (bc.creator === r.creator) agreeCreator++;
}
console.log({ checked: rows.length, missing, agreeMayhem, agreeCreator, ppMayhem: rows.filter((r) => r.is_mayhem).length });
await sql.end();
