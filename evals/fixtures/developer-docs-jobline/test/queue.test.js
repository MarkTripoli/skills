import test from "node:test";
import assert from "node:assert/strict";
import { Queue, backoffDelay } from "../src/index.js";

test("retries a flaky job until it succeeds", async () => {
  const q = new Queue({ baseDelayMs: 1 });
  q.add("flaky", ({ attempt }) => { if (attempt < 3) throw new Error("try again"); });
  const s = await q.run();
  assert.deepEqual(s.done, ["flaky"]);
  assert.equal(s.attempts, 3);
});

test("gives up after retries + 1 attempts", async () => {
  const q = new Queue({ retries: 1, baseDelayMs: 1 });
  q.add("broken", () => { throw new Error("nope"); });
  const s = await q.run();
  assert.equal(s.failed[0].attempts, 2);
});

test("ignores a duplicate idempotency key", () => {
  const q = new Queue();
  assert.equal(q.add("charge", () => {}, { idempotencyKey: "order-42" }), true);
  assert.equal(q.add("charge", () => {}, { idempotencyKey: "order-42" }), false);
});

test("backoff doubles and caps", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => backoffDelay(n)), [100, 200, 400, 800, 1600, 2000]);
});
