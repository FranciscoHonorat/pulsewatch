import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDownStatus, createIdleStatus, createUpStatus } from "../../src/status.ts";

describe("CheckStatus", () => {
  const validCheckedAt = "2026-12-06T15:30:00.000Z";

  it("creates an idle status", () => {
    assert.deepEqual(createIdleStatus(), { state: "idle" });
  });

  it("creates an up status with valid latency and ISO timestamp", () => {
    assert.deepEqual(createUpStatus(0, validCheckedAt), {
      state: "up",
      latencyMs: 0,
      checkedAt: validCheckedAt,
    });
  });

  it("rejects an up status with negative latency", () => {
    assert.throws(() => createUpStatus(-1, validCheckedAt), /latency/i);
  });

  it("rejects an up status with non-finite latency", () => {
    assert.throws(() => createUpStatus(Number.NaN, validCheckedAt), /latency/i);
    assert.throws(() => createUpStatus(Number.POSITIVE_INFINITY, validCheckedAt), /latency/i);
  });

  it("creates a down status with reason", () => {
    assert.deepEqual(createDownStatus("TIMEOUT", validCheckedAt), {
      state: "down",
      reason: "TIMEOUT",
      checkedAt: validCheckedAt,
    });
  });

  it("rejects a down status with blank reason", () => {
    assert.throws(() => createDownStatus("   ", validCheckedAt), /reason/i);
  });
});
