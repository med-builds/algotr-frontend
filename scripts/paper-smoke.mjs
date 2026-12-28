// Read-only checks against an explicitly selected, authenticated paper environment.
import { pathToFileURL } from "node:url";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const hasArray = (field) => (value) => isObject(value) && Array.isArray(value[field]);

export function paperConnection(env = process.env) {
  const url = new URL(env.ALGOTR_PAPER_URL ?? "");
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("Use an origin-only ALGOTR_PAPER_URL without credentials.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw new Error(
      "Use HTTPS or an authenticated local tunnel; never send secrets over remote HTTP.",
    );
  }
  const bearer = env.ALGOTR_API_TOKEN?.trim();
  const username = env.ALGOTR_BASIC_USER;
  const password = env.ALGOTR_BASIC_PASSWORD;
  const basic = Boolean(username && password);
  if ((!bearer && !basic) || (bearer && basic)) {
    throw new Error("Supply either a bearer token or both Basic Auth credentials.");
  }
  const authorization = bearer
    ? `Bearer ${bearer}`
    : `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
  return { url, authorization };
}

export async function smoke(env = process.env, request = fetch) {
  const { url, authorization } = paperConnection(env);
  const get = (path, authenticated = true) =>
    request(new URL(path, url), {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(authenticated ? { Authorization: authorization } : {}),
      },
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  const unauthenticated = await get("/account", false);
  if (![401, 403].includes(unauthenticated.status)) {
    throw new Error("Paper smoke aborted: unauthenticated account request was not denied.");
  }
  const validate = async (path, predicate) => {
    const response = await get(path);
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    if (!predicate(await response.json())) throw new Error(`${path}: unexpected response contract`);
    return path;
  };
  // Do not query further unless paper mode is confirmed by the backend itself.
  await validate(
    "/account",
    (account) => isObject(account) && account.paper === true && account.paper_verified === true,
  );
  const checks = [
    ["/positions", Array.isArray],
    ["/systematic/overview", hasArray("strategies")],
    [
      "/systematic/automation",
      (v) =>
        isObject(v) && isObject(v.config) && ["off", "dry-run", "paper"].includes(v.config.mode),
    ],
    ["/risk/summary", hasArray("limits")],
    ["/systematic/backtests", Array.isArray],
    ["/systematic/ai-benchmarks", Array.isArray],
    ["/systematic/execution-trace?limit=1", Array.isArray],
    ["/intelligence/decisions?limit=1", Array.isArray],
    ["/systematic/readiness", (v) => hasArray("checks")(v) && v.authorization_verified === false],
  ];
  const results = ["/account"];
  for (const [path, predicate] of checks) results.push(await validate(path, predicate));
  return results; // No financial values or credentials are returned or printed.
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const results = await smoke();
    console.log(
      `PASS: authentication enforced, paper mode confirmed, ${results.length} read-only contracts validated.`,
    );
    for (const path of results) console.log(`  GET ${path}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Paper smoke failed.");
    process.exitCode = 1;
  }
}
