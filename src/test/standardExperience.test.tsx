import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { ExperienceSwitch } from "../shell/ExperienceSwitch";
import {
  effectiveExperience,
  STANDARD_DESTINATIONS,
  setExperience,
  standardReturnPath,
  useExperience,
} from "../shell/experience";
import { TopBar } from "../shell/TopBar";
import Activity from "../views/standard/Activity";
import { AutomationEditor, RiskEditor } from "../views/standard/editors";
import {
  type Account,
  type Automation,
  automationChangeBlock,
  decisionLabel,
  groupedProtectionIssues,
  nextHomeAction,
  observed,
  protectionIssues,
  protectionSummary,
  type Readiness,
  requiredPracticeChecks,
} from "../views/standard/model";
import Portfolio from "../views/standard/Portfolio";
import Setup from "../views/standard/Setup";
import { LinkAction } from "../views/standard/shared";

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
    { name: "Automation mode", state: "blocked", detail: "off", required_for_practice: true },
    {
      name: "Cash and long-only account",
      state: "clear",
      detail: "Verified",
      required_for_practice: true,
    },
    {
      name: "Order authorization",
      state: "unknown",
      detail: "Per-order checks required",
      required_for_practice: true,
    },
  ],
};
const reply = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
let current = automation;
let currentAccount = account;
let writes: { mode: string; revision: string | null; body: unknown }[] = [];
let staleOnWrite = false;
let requests: string[] = [];
let alerts: components["schemas"]["Alert"][] = [];
const criticalAlert: components["schemas"]["Alert"] = {
  id: "test-alert",
  time: "2026-12-25T08:00:00Z",
  kind: "connection",
  title: "Connection interrupted",
  detail: "Account stream interrupted",
  symbol: null,
  tier: "P0",
  severity: "critical",
  channels: {},
  acknowledged: null,
  cleared: null,
};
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
  requests = [];
  alerts = [];
  staleOnWrite = false;
  limitWrites = [];
  limits = { ...initialLimits, settings_revision: "limit-revision" };
  setExperience("standard");
  apiFixture.set(async (request) => {
    const path = new URL(request.url).pathname;
    requests.push(`${request.method} ${path}`);
    if (
      [
        "/intelligence/decisions",
        "/orders",
        "/systematic/execution-trace",
        "/positions",
        "/portfolio/history",
      ].includes(path)
    )
      return reply([]);
    if (path === "/alerts") return reply(alerts);
    if (path === "/alerts/test-alert/ack" && request.method === "POST") {
      alerts = alerts.map((alert) =>
        alert.id === "test-alert" ? { ...alert, acknowledged: "2026-12-25T08:02:00Z" } : alert,
      );
      return reply({ ok: true });
    }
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

function Navigation() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <TestMode />
      <LinkAction to="/research">Research details</LinkAction>
      <button type="button" onClick={() => navigate(standardReturnPath(location.state) ?? "/")}>
        Back to standard
      </button>
    </>
  );
}

function CurrentRoute() {
  const location = useLocation();
  return <output>{JSON.stringify({ pathname: location.pathname, state: location.state })}</output>;
}

describe("consumer-first experience", () => {
  it("keeps advanced tools directly reachable and preserves a return path", async () => {
    const user = userEvent.setup();
    mount(
      <>
        <TopBar onOpenCopilot={() => {}} />
        <CurrentRoute />
      </>,
    );

    await user.click(screen.getByRole("button", { name: "Open workspaces and tools" }));
    await screen.findByRole("heading", { name: "Workspaces and tools" });
    await user.click(screen.getByRole("menuitem", { name: "Research" }));

    await waitFor(() => {
      expect(screen.getByText(/"pathname":"\/research"/)).toBeInTheDocument();
      expect(screen.getByText(/"standardReturn":"\/"/)).toBeInTheDocument();
    });
  });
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
  it("switches immediately between Standard and Technical workspaces via ExperienceSwitch", async () => {
    const user = userEvent.setup();
    mount(
      <>
        <ExperienceSwitch compact />
        <TestMode />
      </>,
    );
    const stdBtn = screen.getByRole("button", { name: "Switch to standard experience" });
    const techBtn = screen.getByRole("button", { name: "Switch to technical experience" });
    expect(stdBtn).toHaveAttribute("aria-pressed", "true");
    expect(techBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("standard")).toBeVisible();

    await user.click(techBtn);
    await screen.findByText("advanced");
    expect(techBtn).toHaveAttribute("aria-pressed", "true");
    expect(stdBtn).toHaveAttribute("aria-pressed", "false");

    await user.click(stdBtn);
    await screen.findByText("standard");
    expect(stdBtn).toHaveAttribute("aria-pressed", "true");
    expect(techBtn).toHaveAttribute("aria-pressed", "false");
  });
  it("never treats failed or stale data, or a decision, as execution", () => {
    expect(observed({ data: account, isError: true, dataUpdatedAt: Date.now() })).toBeUndefined();
    expect(
      observed({ data: account, isError: false, dataUpdatedAt: Date.now() - 121_000 }),
    ).toBeUndefined();
    expect(decisionLabel({ action: "authorize", authorized: false })).toBe("Decision declined");
    expect(decisionLabel({ action: "authorize", authorized: true })).toBe("Decision approved");
    expect(protectionSummary(readiness).title).toBe("Checks need attention");
    expect(protectionSummary(undefined).title).toBe("Checks unavailable");
  });
  it("allows preview but never paper with unresolved checks or unverified account", () => {
    const blocked: Readiness = {
      ...readiness,
      checks: [
        ...readiness.checks,
        {
          name: "Shariah evidence",
          state: "unknown",
          detail: "Not supplied",
          required_for_practice: true,
        },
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
          required_for_practice: true,
        })),
        { name: "Automation mode", state: "blocked", detail: "off", required_for_practice: true },
        {
          name: "Order authorization",
          state: "unknown",
          detail: "Independent approvals required",
          required_for_practice: true,
        },
      ],
    };
    expect(automationChangeBlock(account, automation, complete, "paper")).toBeUndefined();
    expect(complete.authorization_verified).toBe(false);
  });
  it("does not gate eligible rules on unrelated research failures, but keeps active failures blocking", () => {
    const allChecks: Readiness = {
      ...readiness,
      checks: requiredPracticeChecks.map((name) => ({
        name,
        state: "clear",
        detail: "Verified",
        required_for_practice: true,
      })),
    };
    const research: Readiness = {
      ...allChecks,
      checks: [
        ...allChecks.checks.map((check) =>
          check.name === "AI ensemble gate"
            ? { ...check, state: "degraded" as const, required_for_practice: false }
            : check,
        ),
        {
          name: "Research market data",
          state: "blocked",
          detail: "BTC/USD cross_source",
          required_for_practice: false,
        },
      ],
    };
    expect(protectionIssues(research)).toHaveLength(0);
    expect(automationChangeBlock(account, automation, research, "paper")).toBeUndefined();
    const active = {
      ...research,
      checks: research.checks.map((check) =>
        check.name === "AI ensemble gate" ? { ...check, required_for_practice: true } : check,
      ),
    };
    expect(automationChangeBlock(account, automation, active, "paper")).toMatch(/Resolve/);
    const lifecycle = {
      ...research,
      checks: research.checks.map((check) =>
        check.name === "Strategy lifecycle" ? { ...check, state: "unknown" as const } : check,
      ),
    };
    expect(automationChangeBlock(account, automation, lifecycle, "paper")).toMatch(/Resolve/);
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
  it("groups missing evidence and flags unexpected authorization failures", () => {
    expect(protectionIssues(readiness)).toHaveLength(requiredPracticeChecks.length - 1);
    expect(protectionIssues(readiness).every((check) => !check.reported)).toBe(true);
    const blocked: Readiness = {
      ...readiness,
      checks: [
        ...readiness.checks,
        {
          name: "Order authorization",
          state: "blocked" as const,
          detail: "Denied",
          required_for_practice: true,
        },
      ],
    };
    expect(protectionSummary(blocked).title).toBe("Practice trading blocked");
    expect(groupedProtectionIssues(blocked)[0]?.id).toBe("safety");
    expect(nextHomeAction(account, { ...automation, halted: "stop" }, blocked, false)?.to).toBe(
      "/risk",
    );
    expect(nextHomeAction(account, automation, blocked, false)?.to).toBe("/setup");
    expect(nextHomeAction(undefined, automation, blocked, true)?.to).toBe("/setup");
  });
  it("opens advanced details without storing an advanced preference and returns to the original view", async () => {
    const user = userEvent.setup();
    mount(<Navigation />);
    await user.click(screen.getByRole("link", { name: "Research details" }));
    expect(screen.getByText("advanced")).toBeVisible();
    expect(JSON.parse(localStorage.getItem("algotr-pref:experience") ?? '""')).toBe("standard");
    await user.click(screen.getByRole("button", { name: "Back to standard" }));
    expect(screen.getByText("standard")).toBeVisible();
    expect(standardReturnPath({ standardReturn: "/command-center?view=orders" })).toBe(
      "/command-center?view=orders",
    );
    expect(standardReturnPath({ standardReturn: "//example.com" })).toBeUndefined();
  });
  it("loads only the selected activity view and defers execution detail", async () => {
    const user = userEvent.setup();
    mount(<Activity />);
    await screen.findByText("No recorded decisions yet.");
    expect(requests).not.toContain("GET /orders");
    expect(requests).not.toContain("GET /systematic/execution-trace");
    await user.click(screen.getByRole("button", { name: "Orders" }));
    await screen.findByText("No broker orders reported in the returned history.");
    expect(requests).not.toContain("GET /systematic/execution-trace");
    await user.click(screen.getByText("Show automation execution records"));
    await screen.findByText("No automation execution records returned.");
    await user.click(screen.getByRole("button", { name: "Alerts" }));
    await screen.findByText("No alerts returned.");
    expect(requests.every((request) => request.startsWith("GET "))).toBe(true);
  });
  it("only acknowledges a critical alert after explicit action and does not imply resolution", async () => {
    alerts = [
      { ...criticalAlert, id: "cleared", title: "Old alert", cleared: "2026-12-25T08:01:00Z" },
      criticalAlert,
    ];
    const user = userEvent.setup();
    mount(<Activity />);
    await user.click(screen.getByRole("button", { name: "Alerts" }));
    const region = await screen.findByRole("region", { name: "Alerts" });
    await within(region).findByText("Connection interrupted");
    expect(within(region).getAllByRole("button", { name: "Acknowledge" })).toHaveLength(1);
    expect(requests.some((r) => r.startsWith("POST"))).toBe(false);
    await user.click(within(region).getByRole("button", { name: "Acknowledge" }));
    await waitFor(() =>
      expect(requests.filter((r) => r === "POST /alerts/test-alert/ack")).toHaveLength(1),
    );
    await within(region).findByText(
      "Acknowledged. This does not resolve the underlying protection issue.",
    );
    expect(within(region).getByText("Acknowledged", { exact: true })).toBeVisible();
  });
  it("loads account history only when requested", async () => {
    const user = userEvent.setup();
    mount(<Portfolio />);
    await screen.findByText("No holdings reported by the broker.");
    expect(requests).not.toContain("GET /portfolio/history");
    await user.click(screen.getByText("Show account value over time"));
    await screen.findByText("Not enough verified account history to show a chart.");
    expect(requests).toContain("GET /portfolio/history");
  });
  it("discloses risk editing only on request without performing a write", async () => {
    const user = userEvent.setup();
    mount(<RiskEditor compact />);
    await screen.findByText("Maximum in one investment");
    expect(screen.queryByLabelText("Maximum in one investment")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Change limits" }));
    expect(screen.getByLabelText("Maximum in one investment")).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Cancel editing" }));
    expect(screen.queryByLabelText("Maximum in one investment")).toBeNull();
    expect(limitWrites).toHaveLength(0);
  });
  it("completes guided setup review without a broker/settings mutation", async () => {
    const user = userEvent.setup();
    mount(<Setup />);
    for (let i = 0; i < 2; i++)
      await user.click(screen.getByRole("button", { name: /^Continue$/ }));
    await user.click(screen.getByRole("button", { name: "Finish setup review" }));
    expect(localStorage.getItem("algotr-pref:setup-reviewed")).toBe("true");
    expect(writes).toHaveLength(0);
    expect(limitWrites).toHaveLength(0);
  });
});
