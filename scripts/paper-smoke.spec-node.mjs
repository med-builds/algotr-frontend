import assert from "node:assert/strict";
import { test } from "node:test";
import { smoke } from "./paper-smoke.mjs";

const env = { ALGOTR_PAPER_URL: "https://paper.example.test", ALGOTR_API_TOKEN: "test-only" };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test("paper-only GET sequence checks auth and never returns financial data", async () => {
  const seen = [];
  const result = await smoke(env, async (url, options) => {
    seen.push([url.pathname, options]);
    if (!options.headers.Authorization) return json({}, 401);
    const payloads = {
      "/account": { paper: true, paper_verified: true },
      "/systematic/overview": { strategies: [] },
      "/systematic/automation": { config: { mode: "off" } },
      "/risk/summary": { limits: [] },
      "/systematic/readiness": { checks: [], authorization_verified: false },
    };
    return json(payloads[url.pathname] ?? []);
  });
  assert.equal(result.length, 10);
  assert.equal(seen.length, 11);
  assert.ok(seen.every(([, options]) => options.method === "GET" && options.redirect === "error"));
  assert.equal(seen[0][1].headers.Authorization, undefined);
  assert.equal(seen[1][1].headers.Authorization, "Bearer test-only");
});

test("aborts before touching portfolio or research if mode is not paper", async () => {
  const seen = [];
  await assert.rejects(
    smoke(env, async (url, options) => {
      seen.push(url.pathname);
      return options.headers.Authorization ? json({ paper: false }) : json({}, 401);
    }),
    /unexpected response contract/,
  );
  assert.deepEqual(seen, ["/account", "/account"]);
});

test("refuses public plaintext transport, ambiguous auth, and unauthenticated access", async () => {
  const never = () => assert.fail("must not send a request");
  await assert.rejects(
    smoke({ ...env, ALGOTR_PAPER_URL: "http://paper.example.test" }, never),
    /HTTPS/,
  );
  await assert.rejects(
    smoke({ ...env, ALGOTR_BASIC_USER: "u", ALGOTR_BASIC_PASSWORD: "p" }, never),
    /either/,
  );
  await assert.rejects(
    smoke(env, async () => json({ paper: true })),
    /was not denied/,
  );
});

test("refuses configured paper mode without broker evidence", async () => {
  const seen = [];
  await assert.rejects(
    smoke(env, async (url, options) => {
      seen.push(url.pathname);
      return options.headers.Authorization
        ? json({ paper: true, paper_verified: false })
        : json({}, 401);
    }),
    /unexpected response contract/,
  );
  assert.deepEqual(seen, ["/account", "/account"]);
});

test("browser guard denies writes and cross-origin requests", async () => {
  const { allowsRead } = await import("./paper-browser-smoke.mjs");
  const origin = "https://paper.example.test";
  assert.equal(allowsRead(origin, `${origin}/account`, "GET"), true);
  assert.equal(allowsRead(origin, `${origin}/account`, "HEAD"), true);
  assert.equal(allowsRead(origin, `${origin}/orders`, "POST"), false);
  assert.equal(allowsRead(origin, `${origin}/orders`, "DELETE"), false);
  assert.equal(allowsRead(origin, "https://other.example.test/account", "GET"), false);
  assert.equal(allowsRead(origin, "http://paper.example.test/account", "GET"), false);
});
