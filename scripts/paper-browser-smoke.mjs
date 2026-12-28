// Authenticated browser smoke. Read-only; no WebSockets or non-origin traffic.
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { paperConnection, smoke } from "./paper-smoke.mjs";

const workspaces = [
  ["/ui/dashboard", "Overview"],
  ["/ui/positions", "Holdings"],
  ["/ui/command-center", "Activity"],
  ["/ui/research", "Research"],
  ["/ui/risk", "Risk"],
  ["/ui/backtesting", "Backtesting"],
  ["/ui/strategies", "Strategies"],
  ["/ui/settings", "Settings"],
];

export function allowsRead(origin, url, method) {
  return new URL(url).origin === origin && ["GET", "HEAD"].includes(method);
}

export async function browserSmoke(env = process.env) {
  const { url, authorization } = paperConnection(env);
  await smoke(env); // Fail closed before the browser opens.
  const browser = await chromium.launch({
    executablePath: env.ALGOTR_CHROMIUM_PATH || undefined,
    headless: true,
  });
  const results = [];
  try {
    for (const [label, viewport, routes] of [
      ["desktop", { width: 1440, height: 900 }, workspaces],
      ["mobile", { width: 390, height: 844 }, workspaces.slice(0, 5)],
    ]) {
      const context = await browser.newContext({ viewport, serviceWorkers: "block" });
      try {
        // Never send a credential to another origin or follow a redirect.
        // The tested routes use direct, same-origin URLs.
        await context.route("**/*", async (route) => {
          const request = route.request();
          if (!allowsRead(url.origin, request.url(), request.method())) {
            await route.abort();
            return;
          }
          try {
            const response = await route.fetch({
              headers: { ...request.headers(), authorization },
              maxRedirects: 0,
              timeout: 30_000,
            });
            if (response.status() >= 300 && response.status() < 400) {
              await route.abort();
              return;
            }
            await route.fulfill({ response });
          } catch {
            await route.abort();
          }
        });
        await context.routeWebSocket("**/*", (socket) => socket.close());
        const page = await context.newPage();
        const errors = [];
        const reads = new Set();
        page.on("pageerror", () => errors.push("uncaught browser error"));
        page.on("response", (response) => {
          if (response.ok()) reads.add(new URL(response.url()).pathname);
        });
        for (const [path, heading] of routes) {
          // The Overview heading and chip may paint before the readiness and
          // holdings queries finish. Wait for those real responses before navigating.
          const required =
            path === "/ui/dashboard" ? ["/account", "/positions", "/systematic/readiness"] : [];
          const pending = Promise.all(
            required.map((endpoint) =>
              page.waitForResponse(
                (response) => new URL(response.url()).pathname === endpoint && response.ok(),
                { timeout: 45_000 },
              ),
            ),
          );
          const response = await page.goto(new URL(path, url).href, {
            waitUntil: "domcontentloaded",
            timeout: 45_000,
          });
          if (!response?.ok()) throw new Error(`${label}: ${path} navigation failed`);
          await page.getByRole("heading", { name: heading, exact: true }).first().waitFor();
          // Actual browser account response and paper badge, not only preflight.
          await page.getByText("PAPER", { exact: true }).first().waitFor({ state: "visible" });
          await pending;
          if (errors.length) throw new Error(`${label}: ${path} caused an uncaught browser error`);
          results.push(`${label}: ${path}`);
        }
        for (const required of ["/account", "/positions", "/systematic/readiness"]) {
          if (!reads.has(required)) throw new Error(`${label}: missing successful GET ${required}`);
        }
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const results = await browserSmoke();
    console.log(`PASS: ${results.length} authenticated read-only browser workspaces.`);
    for (const result of results) console.log(result);
  } catch {
    // Avoid accidental leakage of browser response contents or credentials.
    console.error("Browser smoke failed. Check app availability, contracts and browser install.");
    process.exitCode = 1;
  }
}
