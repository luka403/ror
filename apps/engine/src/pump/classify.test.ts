import { test } from "node:test";
import assert from "node:assert/strict";
import { PUMP_PROGRAM_ID } from "@ror/shared";
import { pumpRanMigrate } from "./graduations.ts";

const BOT = "QECRnxRggfBRxE65mtJ7q7gCLQTMwQ1ZdUWUNEg2yZi";

test("migrate executed by pump is flagged", () => {
  assert.equal(
    pumpRanMigrate([`Program ${BOT} invoke [1]`, `Program ${PUMP_PROGRAM_ID} invoke [2]`, "Program log: Instruction: MigrateV2", `Program ${PUMP_PROGRAM_ID} success`, `Program ${BOT} success`]),
    true,
  );
});

test("curve buy and other programs' migrate logs are not", () => {
  assert.equal(pumpRanMigrate([`Program ${PUMP_PROGRAM_ID} invoke [1]`, "Program log: Instruction: BuyV3", `Program ${PUMP_PROGRAM_ID} success`]), false);
  assert.equal(pumpRanMigrate([`Program ${BOT} invoke [1]`, "Program log: Instruction: Migrate", `Program ${BOT} success`]), false);
});
