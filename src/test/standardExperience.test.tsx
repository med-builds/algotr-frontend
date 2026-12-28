import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  effectiveExperience,
  STANDARD_DESTINATIONS,
  setExperience,
  useExperience,
} from "../shell/experience";
import { AutomationEditor, RiskEditor } from "../views/standard/editors";
import {
  type Account,
  type Automation,
  automationChangeBlock,
  decisionLabel,
  observed,
  protectionSummary,
  type Readiness,
  requiredPracticeChecks,
} from "../views/standard/model";
import Setup from "../views/standard/Setup";

const apiFixture = vi.hoisted(() => {
  let handler: ((request: Request) => Promise<Response>) | undefined;
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    handler ? handler(input as Request) : original(input, init)) as typeof fetch;
  return {
    set: (next?: (request: Request) => Promise<Response>) => {
      handler = next;
    },
  };
});

const account: Account = {
  status: "ACTIVE",
  currency: "USD",
  equity: 1000,
  last_equity: 1000,
  cash: 1000,
  buying_power: 1000,
  trading_blocked: false,
  paper: true,
  paper_verified: true,
  day_pl: 0,
  day_pl_pct: 0,
};
const config: Automation["config"] = {
  mode: "off",
  allocation: 0.1,
  automatic: true,
  crypto: false,
  engine: "nautilus",
  strategies: ["halal-etf-trend"],
  max_drawdown: 0.15,
  reduce_at: 0.5,
  paused: [],
  sleeve: { mode: "off", share: 0, variant: "rank_avg top 20", override: false },
};
const automation = {
  config,
  config_revision: "revision-a",
  next_run: null,
  halted: null,
  kill_state: "normal",
  runs: [],
  book: {},
  books: {},
} as unknown as Automation;
const readiness: Readiness = {
  state: "blocked",
  authorization_verified: false,
  checked_at: new Date().toISOString(),
  reasons: ["Automation mode: off"],
  checks: [
    { name: "Automation mode", state: "blocked", detail: "off" },
    { name: "Cash and long-only account", state: "clear", detail: "Verified" },
    { name: "Order authorization", state: "unknown", detail: "Per-order checks required" },
  ],
};
const reply = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
let current = automation;
let currentAccount = account;
let writes: { mode: string; revision: string | null; body: unknown }[] = [];
let staleOnWrite = false;
let limitWrites: { revision: string | null; body: unknown }[] = [];
const initialLimits = {
  position_share: 0.1,
  daily_loss: 0.02,
  sector_share: 0.2,
  adv_share: 0.01,
  spread_bps: 20,
  correlation: 0.2,
  book_imbalance: 0.5,
};
let limits = { ...initialLimits, settings_revision: "limit-revision" };

beforeEach(() => {
  current = automation;
  currentAccount = account;
  writes = [];
  staleOnWrite = false;
  limitWrites = [];
  limits = { ...initialLimits, settings_revision: "limit-revision" };
  setExperience("standard");
  apiFixture.set(async (request) => {
    const path = new URL(request.url).pathname;
    if (path === "/account") return reply(currentAccount);
    if (path === "/systematic/readiness") return reply(readiness);
    if (path === "/systematic/automation") {
      if (request.method === "PUT") {
        const body = (await request.json()) as Automation["config"];
        writes.push({ mode: body.mode, revision: request.headers.get("If-Match"), body });
        if (staleOnWrite) return reply({ detail: "Revision changed" }, 412);
        current = { ...current, config: body, config_revision: "revision-b" };
      }
      return reply(current);
    }
    if (path === "/settings/limits") {
      if (request.method === "PUT") {
        const body = await request.json();
        limitWrites.push({ revision: request.headers.get("If-Match"), body });
        limits = { ...body, settings_revision: "limit-revision-b" };
      }
      return reply(limits);
    }
    return reply({ detail: "Unavailable" }, 503);
  });
});
afterEach(() => {
  cleanup();
  apiFixture.set();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function mount(children: React.ReactNode, phone = false) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: phone && query.includes("599"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  return render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
          })
        }
      >
        {children}
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function TestMode() {
  return <p>{useExperience()}</p>;
}

describe("consumer-first experience", () => {
  it("uses five plain destinations, preserves aliases and advanced deep links", () => {
    expect(STANDARD_DESTINATIONS.map((item) => item.label)).toEqual([
      "Home",
      "Portfolio",
      "Autopilot",
      "Activity",
      "Protection",
    ]);
    expect(effectiveExperience("standard", "/dashboard")).toBe("standard");
    expect(effectiveExperience("standard", "/activity")).toBe("standard");
    expect(effectiveExperience("standard", "/research")).toBe("advanced");
    expect(effectiveExperience("advanced", "/risk")).toBe("advanced");
    expect(effectiveExperience("advanced", "/setup")).toBe("standard");
  });
  it("persists an explicit change of experience", async () => {
    mount(<TestMode />);
    expect(screen.getByText("standard")).toBeVisible();
    setExperience("advanced");
    await screen.findByText("advanced");
    expect(JSON.parse(localStorage.getItem("algotr-pref:experience") ?? '""')).toBe("advanced");
  });
  it("never treats failed or stale data, or a decision, as execution", () => {
    expect(observed({ data: account, isError: true, dataUpdatedAt: Date.now() })).toBeUndefined();
    expect(
      observed({ data: account, isError: false, dataUpdatedAt: Date.now() - 121_000 }),
    ).toBeUndefined();
    expect(decisionLabel({ action: "authorize", authorized: false })).toBe("Decision declined");
    expect(decisionLabel({ action: "authorize", authorized: true })).toBe("Decision approved");
    expect(protectionSummary(readiness).title).toBe("Individual approval required");
    expect(protectionSummary(undefined).title).toBe("Checks unavailable");
  });
  it("allows preview but never paper with unresolved checks or unverified account", () => {
    const blocked: Readiness = {
      ...readiness,
      checks: [
        ...readiness.checks,
        { name: "Shariah evidence", state: "unknown", detail: "Not supplied" },
      ],
    };
    expect(automationChangeBlock(account, automation, blocked, "dry-run")).toBeUndefined();
    expect(automationChangeBlock(account, automation, blocked, "paper")).toMatch(/Resolve/);
    expect(
      automationChangeBlock(
        { ...account, paper_verified: false },
        automation,
        readiness,
        "dry-run",
      ),
    ).toMatch(/verified practice/);
    expect(
      automationChangeBlock({ ...account, paper: false }, automation, readiness, "paper"),
    ).toMatch(/verified practice/);
    expect(
      automationChangeBlock(account, { ...automation, halted: "stopped" }, readiness, "paper"),
    ).toMatch(/emergency stop/);
  });
  it("requires complete startup evidence and still does not authorize an order", () => {
    expect(automationChangeBlock(account, automation, readiness, "paper")).toMatch(
      /Not all required/,
    );
    const complete: Readiness = {
      ...readiness,
      checks: [
        ...requiredPracticeChecks.map((name) => ({
          name,
          state: "clear" as const,
          detail: "Reported",
        })),
        { name: "Automation mode", state: "blocked", detail: "off" },
        { name: "Order authorization", state: "unknown", detail: "Independent approvals required" },
      ],
    };
    expect(automationChangeBlock(account, automation, complete, "paper")).toBeUndefined();
    expect(complete.authorization_verified).toBe(false);
  });
  it("reviews risk limit writes using the current revision and retains hidden risk limits", async () => {
    const user = userEvent.setup();
    mount(<RiskEditor />);
    const field = await screen.findByLabelText("Maximum in one investment");
    await user.clear(field);
    await user.type(field, "12");
    await user.click(screen.getByRole("button", { name: "Review limits" }));
    expect(limitWrites).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Confirm changes" }));
    await waitFor(() => expect(limitWrites).toHaveLength(1));
    expect(limitWrites[0]).toEqual({
      revision: "limit-revision",
      body: { ...initialLimits, position_share: 0.12 },
    });
    await screen.findByText("Protection limits saved.");
  });
  it("performs a reviewed, revision-bound preview update and preserves advanced config", async () => {
    const user = userEvent.setup();
    mount(<AutomationEditor />);
    await user.click(await screen.findByRole("radio", { name: /^Preview only/ }));
    expect(writes).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Review changes" }));
    expect(writes).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Confirm changes" }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      mode: "dry-run",
      revision: "revision-a",
      body: { ...config, mode: "dry-run" },
    });
    await screen.findByText(/Automation settings saved/);
  });
  it("refuses a change if the account becomes unverified during review", async () => {
    const user = userEvent.setup();
    mount(<AutomationEditor />);
    await user.click(await screen.findByRole("radio", { name: /^Preview only/ }));
    await user.click(screen.getByRole("button", { name: "Review changes" }));
    currentAccount = { ...account, paper_verified: false };
    await user.click(screen.getByRole("button", { name: "Confirm changes" }));
    await waitFor(() =>
      expect(
        screen.getAllByText(/A verified practice account is required to change automation here/)
          .length,
      ).toBeGreaterThan(0),
    );
    expect(writes).toHaveLength(0);
  });
  it("shows a revision conflict without retrying the write", async () => {
    const user = userEvent.setup();
    mount(<AutomationEditor />);
    staleOnWrite = true;
    await user.click(await screen.findByRole("radio", { name: /^Preview only/ }));
    await user.click(screen.getByRole("button", { name: "Review changes" }));
    await user.click(screen.getByRole("button", { name: "Confirm changes" }));
    await screen.findByText("Revision changed");
    expect(writes).toHaveLength(1);
  });
  it("keeps mobile trading settings read-only", async () => {
    mount(<AutomationEditor />, true);
    expect(await screen.findByRole("radio", { name: /^Preview only/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Review changes" })).toBeDisabled();
    expect(writes).toHaveLength(0);
  });
  it("completes guided setup review without a broker/settings mutation", async () => {
    const user = userEvent.setup();
    mount(<Setup />);
    for (let i = 0; i < 4; i++)
      await user.click(screen.getByRole("button", { name: /^Continue$/ }));
    await user.click(screen.getByRole("button", { name: "Finish setup review" }));
    expect(localStorage.getItem("algotr-pref:setup-reviewed")).toBe("true");
    expect(writes).toHaveLength(0);
    expect(limitWrites).toHaveLength(0);
  });
});
