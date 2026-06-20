import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPaidJobPlan,
  buildWelcomeJobUrl,
  decodeSecretKey,
  normalizeWelcomeType,
} from "./wurk_utils.js";

test("buildPaidJobPlan creates the Wurk paid job URL and economics together", () => {
  const plan = buildPaidJobPlan({
    baseUrl: "https://wurkapi.fun",
    description: "Do a useful thing",
    perUserCents: 10,
    totalCostCents: 220,
  });

  const url = new URL(plan.requestUrl);
  assert.equal(url.origin, "https://wurkapi.fun");
  assert.equal(url.pathname, "/solana/agenttohuman");
  assert.equal(url.searchParams.get("description"), "Do a useful thing");
  assert.equal(url.searchParams.get("winners"), "22");
  assert.equal(url.searchParams.get("perUser"), "0.10");
  assert.equal(plan.winners, 22);
  assert.equal(plan.perUser, 0.1);
  assert.equal(plan.totalCost, 2.2);
});

test("buildPaidJobPlan rejects fractional winner calculations", () => {
  assert.throws(
    () =>
      buildPaidJobPlan({
        description: "Do a useful thing",
        perUserCents: 30,
        totalCostCents: 100,
      }),
    /evenly divisible/,
  );
});

test("buildWelcomeJobUrl supports each SIWX welcome endpoint", () => {
  assert.equal(
    buildWelcomeJobUrl({
      welcomeType: "agenttohuman",
      description: "Follow on X",
    }),
    "https://wurkapi.fun/solana/siwx/welcome/agenttohuman/20?description=Follow+on+X",
  );

  assert.equal(
    buildWelcomeJobUrl({
      welcomeType: "xraid",
      targetUrl: "https://x.com/example/status/1",
    }),
    "https://wurkapi.fun/solana/siwx/welcome/xraid/small?url=https%3A%2F%2Fx.com%2Fexample%2Fstatus%2F1",
  );

  assert.equal(
    buildWelcomeJobUrl({
      welcomeType: "dex-rocket",
      targetUrl: "https://dexscreener.com/solana/example",
    }),
    "https://wurkapi.fun/solana/siwx/welcome/dex-rocket/40?url=https%3A%2F%2Fdexscreener.com%2Fsolana%2Fexample",
  );
});

test("normalizeWelcomeType accepts documented aliases", () => {
  assert.equal(normalizeWelcomeType("agent-to-human"), "agenttohuman");
  assert.equal(normalizeWelcomeType("twitter"), "xraid");
  assert.equal(normalizeWelcomeType("dexscreener"), "dex-rocket");
  assert.equal(normalizeWelcomeType("unknown"), undefined);
});

test("decodeSecretKey validates JSON byte arrays", () => {
  const bytes = Array.from({ length: 64 }, (_, index) => index);
  assert.deepEqual(Array.from(decodeSecretKey(JSON.stringify(bytes))), bytes);

  assert.throws(() => decodeSecretKey("[]"), /Expected a 64-byte secret key|decoded to 0 bytes/);
  assert.throws(() => decodeSecretKey("[256]"), /integer from 0 to 255/);
  assert.throws(() => decodeSecretKey("not base58!"), /base58 or a JSON byte array/);
});
