import postgres from "postgres";

const url = process.env.DATABASE_URL ?? "postgres://ror:ror@localhost:55432/ror";

/** Shared connection pool. numeric columns come back as strings; we keep them that way (raw u64s). */
export const sql = postgres(url, { max: 5, onnotice: () => {} });
