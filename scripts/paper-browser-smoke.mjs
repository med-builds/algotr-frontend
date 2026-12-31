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

const desktopOnly = new Set(["/ui/backtesting", "/ui/strategies", "/ui/settings"]);

async function inspectWorkspace(page, path, label) {
  if (label === "mobile" && desktopOnly.has(path)) {
    await page.getByText("Desktop required", { exact: true }).waitFor({ state: "visible" });
    return;
  }
  switch (path) {
    case "/ui/risk":
      await page.getByRole("region", { name: "Risk limit summary" }).waitFor();
      await page.getByRole("button", { name: "Exposure, value at risk and correlations" }).click();
      await page.getByRole("img", { name: "Exposure by sector" }).locator("svg").first().waitFor();
      break;
    case "/ui/strategies": {
      const search = page.getByRole("textbox", { name: "Search strategies" });
      await search.fill("__algotr_smoke_no_match__");
      const catalog = page.getByRole("region", { name: "Strategy catalog" });
      await catalog.getByText("No matching strategies", { exact: true }).waitFor();
      await search.clear();
      await catalog
        .getByText("No matching strategies", { exact: true })
        .waitFor({ state: "hidden" });
      const filters = page.getByRole("group", { name: "Filter strategy status" });
      const selected = filters.getByRole("button", { name: /^Selected \(\d+\)$/ });
      const all = filters.getByRole("button", { name: /^All \(\d+\)$/ });
      await selected.click();
      await filters.getByRole("button", { name: /^Selected \(\d+\)$/, pressed: true }).waitFor();
      await all.click();
      await filters.getByRole("button", { name: /^All \(\d+\)$/, pressed: true }).waitFor();
      break;
    }
    case "/ui/backtesting":
      await page.getByRole("button", { name: "New backtest", exact: true }).click();
      await page.getByLabel("Rule", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Advanced sweep parameters" }).click();
      await page.getByLabel("Years", { exact: true }).waitFor();
      break;
    case "/ui/settings": {
      const mode = page.getByLabel("Mode", { exact: true });
      await mode.waitFor();
      // Exercise the reviewed draft without ever sending a settings mutation.
      const saved = await mode.inputValue();
      await mode.selectOption(saved === "off" ? "dry-run" : "off");
      await page.getByText("Unsaved changes", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Discard changes", exact: true }).click();
      if ((await mode.inputValue()) !== saved) throw new Error("Discard did not restore mode");
      await page
        .getByRole("button", { name: "Defaults", exact: true })
        .and(page.locator(":enabled"))
        .waitFor();
      await page.getByRole("tab", { name: "Alerts", exact: true }).click();
      await page.getByRole("heading", { name: "Alert channels" }).waitFor();
      await page.locator("#webhook:enabled").waitFor();
      await page.getByRole("tab", { name: "Trading controls", exact: true }).click();
      await mode.waitFor();
      break;
    }
  }
}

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
      ["mobile", { width: 390, height: 844 }, workspaces],
    ]) {
      const context = await browser.newContext({ viewport, serviceWorkers: "block" });
      try {
        // Never send a credential to another origin or follow a redirect.
        // The tested routes use direct, same-origin URLs.
        const attemptedWrites = [];
        await context.route("**/*", async (route) => {
          const request = route.request();
          if (!allowsRead(url.origin, request.url(), request.method())) {
            if (
              new URL(request.url()).origin === url.origin &&
              !["GET", "HEAD"].includes(request.method())
            )
              attemptedWrites.push(request.method());
            await route.abort().catch(() => {
              /* Navigation can cancel or already handle this route. Never retry. */
            });
            return;
          }
          try {
            const response = await route.fetch({
              headers: { ...request.headers(), authorization },
              maxRedirects: 0,
              timeout: 30_000,
            });
            if (response.status() >= 300 && response.status() < 400) {
              await route.abort().catch(() => {
                /* Navigation can cancel or already handle this route. Never retry. */
              });
              return;
            }
            await route.fulfill({ response });
          } catch {
            await route.abort().catch(() => {
              /* Navigation can cancel or already handle this route. Never retry. */
            });
          }
        });
        await context.routeWebSocket("**/*", (socket) => socket.close());
        await context.addInitScript(() => {
          if (!localStorage.getItem("algotr-pref:experience")) {
            localStorage.setItem("algotr-pref:experience", JSON.stringify("advanced"));
          }
        });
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
          if (!(label === "mobile" && desktopOnly.has(path))) {
            await page.getByRole("heading", { name: heading, exact: true }).first().waitFor();
          }
          // Actual browser account response and paper badge, not only preflight.
          await page.getByText("PAPER", { exact: true }).first().waitFor({ state: "visible" });
          await pending;
          try {
            await inspectWorkspace(page, path, label);
          } catch {
            throw new Error(`${label}: ${path} workspace interaction failed`);
          }
          if (errors.length) throw new Error(`${label}: ${path} caused an uncaught browser error`);
          results.push(`${label}: ${path}`);
        }
        let standardPhase = "switch";
        try {
          await page.getByRole("button", { name: "Switch to standard experience" }).click();
          // Settings is a shared destination, so changing mode preserves the route.
          await page.getByRole("heading", { name: "Settings", exact: true, level: 1 }).waitFor();
          await page.getByText("Practice account", { exact: true }).waitFor();
          const nav = page.getByRole("navigation", { name: "Primary navigation" });
          for (const name of ["Home", "Portfolio", "Autopilot", "Activity", "Protection"]) {
            standardPhase = name;
            await nav.getByRole("link", { name, exact: true }).click();
            await page
              .getByRole("heading", {
                name: name === "Home" ? "Overview" : name,
                exact: true,
                level: 1,
              })
              .waitFor();
            await page.getByText("Practice account", { exact: true }).waitFor();
            if (name === "Autopilot") {
              const off = page.getByRole("radio", { name: /^Off/ });
              standardPhase = "Autopilot load";
              await off.waitFor();
              if (label === "mobile" && !(await off.isDisabled()))
                throw new Error("Mobile automation is writable");
              if (label === "desktop") {
                const preview = page.getByRole("radio", { name: /^Preview only/ });
                const target = (await preview.isChecked()) ? off : preview;
                standardPhase = "Autopilot edit";
                await target.check();
                standardPhase = "Autopilot review";
                await page.getByRole("button", { name: "Review changes", exact: true }).click();
                await page.getByRole("dialog", { name: "Review automation changes" }).waitFor();
                await page.getByRole("button", { name: "Cancel", exact: true }).click();
                await page
                  .getByRole("dialog", { name: "Review automation changes" })
                  .waitFor({ state: "hidden" });
                standardPhase = "Autopilot discard";
                await page.getByRole("button", { name: "Discard changes", exact: true }).click();
              }
            }
            if (name === "Activity") {
              await page.getByRole("button", { name: "Orders", exact: true }).click();
              await page.getByRole("region", { name: "Recent broker orders" }).waitFor();
              await page.getByText("Show automation execution records", { exact: true }).click();
              await page
                .getByRole("region", { name: "Automation execution records", exact: true })
                .waitFor();
              await page.getByRole("button", { name: "Alerts", exact: true }).click();
              await page.getByRole("region", { name: "Alerts", exact: true }).waitFor();
              await page.getByRole("button", { name: "Decisions", exact: true }).click();
            }
            if (name === "Portfolio") {
              await page.getByText("Show account value over time", { exact: true }).click();
              await page.getByRole("group", { name: "History period" }).waitFor();
            }
            if (name === "Protection") {
              await page.getByRole("region", { name: "Safety checks" }).waitFor();
              await page.getByText("Maximum in one investment", { exact: true }).waitFor();
              if (label === "mobile") {
                if (await page.getByRole("button", { name: "Change limits" }).count())
                  throw new Error("Mobile protection is writable");
              } else {
                await page.getByRole("button", { name: "Change limits" }).click();
                await page.getByLabel("Maximum in one investment").waitFor();
                await page.getByRole("button", { name: "Cancel editing" }).click();
              }
              await page.getByText("Show account and screening records", { exact: true }).click();
              await page.getByRole("region", { name: "Shariah screening", exact: true }).waitFor();
            }
            if (
              ["Home", "Autopilot", "Protection", "Activity"].includes(name) &&
              env.ALGOTR_SMOKE_SCREENSHOTS
            )
              await page.screenshot({
                animations: "disabled",
                path: `${env.ALGOTR_SMOKE_SCREENSHOTS}/standard-${label}${name === "Home" ? "" : `-${name.toLowerCase()}`}.png`,
              });
            if (name === "Autopilot") {
              standardPhase = "Autopilot technical return";
              await page.getByText("How decisions are made", { exact: true }).click();
              await page.getByRole("link", { name: "Research and models in Technical" }).click();
              await page.waitForURL(new URL("/ui/research", url).href);
              await page
                .getByRole("button", { name: "Switch to technical experience", pressed: true })
                .waitFor();
              await page.getByRole("button", { name: "Switch to standard experience" }).click();
              await page.waitForURL(new URL("/ui/automation", url).href);
              await page.getByRole("heading", { name: "Autopilot", level: 1 }).waitFor();
            }
            results.push(`${label}: standard ${name}`);
          }
          standardPhase = "Settings";
          await page.getByRole("button", { name: "Settings", exact: true }).click();
          await page.getByRole("heading", { name: "Settings", exact: true, level: 1 }).waitFor();
          standardPhase = "Setup";
          await page.getByRole("link", { name: "Review account setup" }).click();
          await page.getByRole("heading", { name: "Set up ALGOTr" }).waitFor();
          for (let step = 0; step < 2; step++) {
            standardPhase = `Setup step ${step + 1}`;
            await page.getByRole("button", { name: "Continue", exact: true }).click();
          }
          standardPhase = "Setup finish";
          await page.getByRole("button", { name: "Finish setup review" }).click();
          await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
          standardPhase = "Setup reload";
          if (new URL(page.url()).pathname !== "/ui/") throw new Error("Noncanonical home route");
          await page.reload({ waitUntil: "domcontentloaded" });
          await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
          if (errors.length)
            throw new Error(`${label}: standard experience caused an uncaught browser error`);
          results.push(`${label}: standard Settings`, `${label}: standard Setup`);
        } catch {
          if (env.ALGOTR_SMOKE_SCREENSHOTS)
            await page
              .screenshot({ path: `${env.ALGOTR_SMOKE_SCREENSHOTS}/failure-${label}.png` })
              .catch(() => {});
          throw new Error(`${label}: standard ${standardPhase} interaction failed`);
        }
        if (attemptedWrites.length) throw new Error("Unexpected browser mutation attempt");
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
  } catch (error) {
    // Only allow our route-scoped diagnostics; Playwright failures can include page data.
    const message =
      error instanceof Error &&
      /^(desktop|mobile): (\/ui\/[a-z-]+ (navigation failed|workspace interaction failed|caused an uncaught browser error)|standard (switch|Home|Portfolio|Autopilot(?: load| edit| review| discard)?|Activity|Protection|Settings|Setup(?: step [1-4]| finish| reload)?) interaction failed)$/.test(
        error.message,
      )
        ? error.message
        : "Check app availability, contracts and browser install.";
    console.error(`Browser smoke failed. ${message}`);
    process.exitCode = 1;
  }
}
