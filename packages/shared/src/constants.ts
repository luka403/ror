// On-chain addresses used across apps. All verified on 2026-12-02 (see docs/PLAN.md §11, §13).

/** pump.fun bonding-curve program. */
export const PUMP_PROGRAM_ID = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
/** PumpSwap AMM program (graduated tokens land here). */
export const PUMP_AMM_PROGRAM_ID = "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA";
/** pump Global account. */
export const PUMP_GLOBAL = "4wTV1YmiEkRvAtNtsSGPtUrqRYQMe5SKy2uB4Jjaxnjf";
/**
 * Global.withdraw_authority. Every migrate / migrate_v2 tx references it, so its signature
 * history enumerates all graduations with plain public RPC.
 */
export const PUMP_WITHDRAW_AUTHORITY = "39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg";
/** Git commit of pump-fun/pump-public-docs whose IDL we decode against. */
export const PUMP_IDL_COMMIT = "e244b35";

export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MAINNET_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/** pm-AMM program (same id on devnet and mainnet). */
export const PM_AMM_PROGRAM_ID = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
/** Devnet mock USDC (6 decimals) used as pm-AMM collateral on devnet. */
export const PM_AMM_DEVNET_USDC = "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";
export const PM_AMM_DEVNET_FAUCET = "https://pm-amm-devnet.vercel.app/api/faucet";
export const PM_AMM_DEVNET_APP = "https://pm-amm-devnet.vercel.app";

/** SPL Memo program v2. */
export const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

/** Anchor `emit_cpi!` events are self-CPIs whose data starts with this 8-byte tag. */
export const ANCHOR_EVENT_IX_TAG = Uint8Array.from([0xe4, 0x45, 0xa5, 0x2e, 0x51, 0xcb, 0x9a, 0x1d]);

/** pump events report SOL-quoted curves/pools with the default pubkey as quote_mint (not WSOL). */
export const NATIVE_SOL_QUOTE = "11111111111111111111111111111111";
/** PUMP token mint; some curves are quoted in PUMP (seen in migrations on 2026-12-03). */
export const PUMP_TOKEN_MINT = "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn";

export function quoteLabel(mint: string): string {
  if (mint === NATIVE_SOL_QUOTE || mint === WSOL_MINT) return "SOL";
  if (mint === USDC_MAINNET_MINT) return "USDC";
  if (mint === PUMP_TOKEN_MINT) return "PUMP";
  return "OTHER";
}
