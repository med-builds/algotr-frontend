import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { Backtesting } from "../views/Backtesting";
import { Outcomes } from "../views/Outcomes";
import { Research } from "../views/Research";

type VetoStudy = components["schemas"]["VetoStudy"];
type BacktestRun = components["schemas"]["BacktestRun"];
type OutcomesPayload = components["schemas"]["Outcomes"];

type FetchHandler = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const fetchBridge = vi.hoisted(() => {
  const realFetch = globalThis.fetch;
  let activeHandler: FetchHandler | null = null;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (activeHandler) return activeHandler(input, init);
    return realFetch(input, init);
  }) as typeof fetch;
  return {
    set(handler: FetchHandler | null) {
      activeHandler = handler;
    },
  };
});

vi.mock("@blueprintjs/core", async () => {
  const actual = await vi.importActual<typeof import("@blueprintjs/core")>("@blueprintjs/core");
  return {
    ...actual,
    Icon: ({ icon }: { icon?: string }) =>
      icon ? <span className="bp6-icon" data-icon={String(icon)} aria-hidden="true" /> : null,
  };
});

vi.mock("../components/Chart", () => ({
  Chart: ({ label }: { label: string }) => <div role="img" aria-label={label} />,
  chartSymbol: () => undefined,
}));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function stubMatchMedia(phone: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("max-width: 599px") ? phone : false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
}

function renderWithProviders(node: React.ReactElement, initialEntry = "/research") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>{node}</MemoryRouter>
    </QueryClientProvider>,
  );
}

function collectConsoleMessages(
  warnSpy: ReturnType<typeof vi.spyOn>,
  errorSpy: ReturnType<typeof vi.spyOn>,
): string[] {
  return [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((call) => call.map(String).join(" "));
}

function assertNoDuplicateNodeIdWarnings(
  warnSpy: ReturnType<typeof vi.spyOn>,
  errorSpy: ReturnType<typeof vi.spyOn>,
) {
  const duplicateMessages = collectConsoleMessages(warnSpy, errorSpy).filter(
    (msg) =>
      msg.includes("AG Grid #2") ||
      msg.toLowerCase().includes("duplicate node id") ||
      msg.includes("nodeId=372"),
  );
  expect(duplicateMessages).toEqual([]);
}

function makeVetoStudy(): VetoStudy {
  return {
    start: "2024-01-02",
    end: "2026-12-28",
    events: 420,
    names: 18,
    horizons: [
      {
        sessions: 1,
        events: 420,
        days: 372,
        vetoed_return: -0.0045,
        others_return: 0.0012,
        mean_excess: -0.0057,
        t_statistic: -2.35,
        share_below: 0.61,
      },
      {
        sessions: 5,
        events: 418,
        days: 372,
        vetoed_return: -0.011,
        others_return: 0.004,
        mean_excess: -0.015,
        t_statistic: -3.1,
        share_below: 0.64,
      },
      {
        sessions: 21,
        events: 410,
        days: 372,
        vetoed_return: -0.022,
        others_return: 0.011,
        mean_excess: -0.033,
        t_statistic: -3.85,
        share_below: 0.68,
      },
    ],
    kinds: [
      {
        kind: "guidance",
        events: 150,
        excess: { "1": -0.0085, "5": -0.0195, "21": -0.034 },
      },
      {
        kind: "halt",
        events: 90,
        excess: { "1": -0.0125, "5": -0.024, "21": 0.0035 },
      },
      {
        kind: "legal",
        events: 110,
        excess: { "1": -0.004, "5": -0.011, "21": -0.028 },
      },
      {
        kind: "regulatory",
        events: 70,
        excess: { "1": -0.006, "5": -0.0145, "21": -0.0215 },
      },
    ],
    notes: ["Persisted study across 372 vetoed sessions."],
  };
}

function makeBacktestRunWithSharedFoldStart(): BacktestRun {
  return {
    id: "bt-shared-fold-start",
    created: "2026-12-28T16:00:00Z",
    request: {
      family: "halal-etf-trend",
      years: 5,
      window: { start: 100, stop: 200, step: 50 },
      top_n: null,
      event: false,
    },
    status: "complete",
    detail: null,
    start: "2021-01-04",
    end: "2026-12-28",
    trials: 3,
    best: "150d",
    variants: [
      {
        label: "150d",
        window: 150,
        top_n: 1,
        sharpe: 1.12,
        cagr: 0.11,
        max_drawdown: 0.09,
        total_return: 0.65,
        deflated_sharpe: 0.72,
        checks_passed: 5,
      },
    ],
    growth: [],
    checks: [{ name: "Positive Sharpe", passed: true }],
    folds: [
      {
        start: "2022-01-03",
        end: "2023-01-03",
        sharpe: 0.95,
        cagr: 0.08,
        max_drawdown: 0.07,
        win_rate: 0.54,
        passed: true,
      },
      {
        start: "2022-01-03",
        end: "2023-06-30",
        sharpe: 1.18,
        cagr: 0.12,
        max_drawdown: 0.06,
        win_rate: 0.57,
        passed: true,
      },
    ],
    trades: [],
    heatmap: null,
    bias: [{ name: "Point-in-time universe", applied: true, detail: "Verified" }],
    event: null,
  };
}

function makeOutcomesWithDuplicateRecent(): OutcomesPayload {
  return {
    regime: null,
    accuracy: [
      { source: "finbert", window: 30, signals: 12, hit_rate: 0.58 },
      { source: "finbert", window: 90, signals: 30, hit_rate: 0.55 },
      { source: "finbert", window: 365, signals: 110, hit_rate: 0.54 },
    ],
    regimes: [{ source: "finbert", regime: "trending", signals: 45, hit_rate: 0.6 }],
    calibration: [{ source: "finbert", low: 0.6, high: 0.8, headlines: 20, hit_rate: 0.65 }],
    importance: [],
    recent: [
      {
        source: "finbert",
        day: "2026-12-28",
        symbol: "SPUS",
        direction: "bullish",
        confidence: 0.82,
        detail: "SPUS quarterly rebalance commentary",
        realized: 0.011,
        right: true,
      },
      {
        source: "finbert",
        day: "2026-12-28",
        symbol: "SPUS",
        direction: "bullish",
        confidence: 0.64,
        detail: "SPUS quarterly rebalance commentary",
        realized: 0.011,
        right: true,
      },
    ],
    notes: [],
  };
}

describe("AG Grid unique rowId regression & NewsVetoStudyPanel", () => {
  const originalMatchMedia = window.matchMedia;
  let warnSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    stubMatchMedia(false);
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    assertNoDuplicateNodeIdWarnings(warnSpy, errorSpy);
    warnSpy.mockRestore();
    errorSpy.mockRestore();
    cleanup();
    fetchBridge.set(null);
    window.matchMedia = originalMatchMedia;
  });

  it("renders 1d/5d/21d horizons, shared 372 days, and formatted excess columns on Replay & Vetoes without AG Grid #2 warnings", async () => {
    const study = makeVetoStudy();
    fetchBridge.set(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const pathname = new URL(url, window.location.origin).pathname;

      if (pathname === "/scanner/vetoes") return jsonResponse(study);
      if (pathname === "/scanner/evaluation") return jsonResponse(null);
      if (pathname === "/scanner/shadow") return jsonResponse({ horizons: [], summary: [] });
      if (pathname === "/scanner/sleeve") {
        return jsonResponse({ variant: null, passed: false, criteria: [], holdings: [] });
      }
      if (pathname === "/systematic/strategies") return jsonResponse([]);
      if (pathname === "/systematic/ai-benchmarks") return jsonResponse([]);
      if (pathname === "/systematic/ai-challengers") return jsonResponse([]);
      if (pathname === "/systematic/research-catalog") return jsonResponse([]);
      if (pathname === "/systematic/execution-trace") return jsonResponse([]);
      if (pathname === "/intelligence/evidence") return jsonResponse([]);
      return jsonResponse({});
    });

    const user = userEvent.setup();
    renderWithProviders(<Research />, "/research");

    const replayTab = await screen.findByRole("tab", { name: "Replay & Vetoes" });
    await user.click(replayTab);

    const horizonGrid = await screen.findByRole(
      "region",
      { name: "News veto efficacy by horizon" },
      { timeout: 4000 },
    );
    await waitFor(() => {
      expect(horizonGrid.querySelectorAll(".ag-row")).toHaveLength(3);
    });

    expect(within(horizonGrid).getByText("1d")).toBeInTheDocument();
    expect(within(horizonGrid).getByText("5d")).toBeInTheDocument();
    expect(within(horizonGrid).getByText("21d")).toBeInTheDocument();
    expect(within(horizonGrid).getAllByText("372")).toHaveLength(3);
    expect(within(horizonGrid).queryByText("372d")).not.toBeInTheDocument();

    const kindGrid = await screen.findByRole("region", {
      name: "News veto efficacy by veto reason",
    });
    await waitFor(() => {
      expect(kindGrid.querySelectorAll(".ag-row")).toHaveLength(4);
    });

    expect(within(kindGrid).getByText("1d excess")).toBeInTheDocument();
    expect(within(kindGrid).getByText("5d excess")).toBeInTheDocument();
    expect(within(kindGrid).getByText("21d excess")).toBeInTheDocument();
    expect(within(kindGrid).queryByText("372d excess")).not.toBeInTheDocument();

    expect(within(kindGrid).getByText("−0.85%")).toBeInTheDocument();
    expect(within(kindGrid).getByText("−1.95%")).toBeInTheDocument();
    expect(within(kindGrid).getByText("−3.40%")).toBeInTheDocument();
    expect(within(kindGrid).getByText("−1.25%")).toBeInTheDocument();
    expect(within(kindGrid).getByText("−2.40%")).toBeInTheDocument();
    expect(within(kindGrid).getByText("+0.35%")).toBeInTheDocument();
    expect(within(kindGrid).queryByText("—")).not.toBeInTheDocument();

    assertNoDuplicateNodeIdWarnings(warnSpy, errorSpy);
  });

  it("renders Backtesting walk-forward folds sharing a start date without AG Grid #2 warnings", async () => {
    const run = makeBacktestRunWithSharedFoldStart();
    fetchBridge.set(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const pathname = new URL(url, window.location.origin).pathname;

      if (pathname === "/systematic/backtests") return jsonResponse([run]);
      if (pathname === `/systematic/backtests/${run.id}`) return jsonResponse(run);
      return jsonResponse({});
    });

    const user = userEvent.setup();
    renderWithProviders(<Backtesting />, "/backtesting");

    const disclosureBtn = await screen.findByRole(
      "button",
      { name: "Walk-forward testing and bias controls" },
      { timeout: 4000 },
    );
    await user.click(disclosureBtn);

    const foldsGrid = await screen.findByRole("region", { name: "Walk-forward folds" });
    await waitFor(() => {
      expect(foldsGrid.querySelectorAll(".ag-row")).toHaveLength(2);
    });

    expect(within(foldsGrid).getByText("2022-01-03 to 2023-01-03")).toBeInTheDocument();
    expect(within(foldsGrid).getByText("2022-01-03 to 2023-06-30")).toBeInTheDocument();

    assertNoDuplicateNodeIdWarnings(warnSpy, errorSpy);
  });

  it("renders duplicate same-day Outcomes recent rows without AG Grid #2 warnings", async () => {
    const outcomes = makeOutcomesWithDuplicateRecent();
    fetchBridge.set(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const pathname = new URL(url, window.location.origin).pathname;

      if (pathname === "/systematic/outcomes") return jsonResponse(outcomes);
      return jsonResponse({});
    });

    renderWithProviders(<Outcomes />, "/outcomes");

    const recentGrid = await screen.findByRole(
      "region",
      { name: "Recent prediction outcomes" },
      { timeout: 4000 },
    );
    await waitFor(() => {
      expect(recentGrid.querySelectorAll(".ag-row")).toHaveLength(2);
    });

    expect(within(recentGrid).getByText("82%")).toBeInTheDocument();
    expect(within(recentGrid).getByText("64%")).toBeInTheDocument();
    expect(within(recentGrid).getAllByText("SPUS quarterly rebalance commentary")).toHaveLength(2);

    assertNoDuplicateNodeIdWarnings(warnSpy, errorSpy);
  });
});
