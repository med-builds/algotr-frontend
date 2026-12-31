import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { cumulative } from "../views/OrderBook";
import { DriftBanner, driftRetrainingStatus } from "../views/Signals";
import { shown, standing } from "../views/Strategies";
import {
  type Explanations,
  MIN_HISTORY,
  narrative,
  percentile,
  signalsOf,
  waterfall,
} from "../views/xai";

type DriftStatus = components["schemas"]["DriftStatus"];
type AgentsStatus = components["schemas"]["AgentsStatus"];

const mocks = vi.hoisted(() => ({
  drift: undefined as DriftStatus | undefined,
  agentsStatus: undefined as AgentsStatus | undefined,
}));

vi.mock("@blueprintjs/core", async () => {
  const actual = await vi.importActual<typeof import("@blueprintjs/core")>("@blueprintjs/core");
  return {
    ...actual,
    Icon: ({ icon }: { icon?: string }) =>
      icon ? createElement("span", { "data-icon": String(icon), "aria-hidden": "true" }) : null,
  };
});

vi.mock("../api/client", async () => {
  const actual = await vi.importActual<typeof import("../api/client")>("../api/client");
  return {
    ...actual,
    api: {
      ...actual.api,
      useQuery: (method: string, path: string) => {
        if (method === "get" && path === "/drift/status") {
          return { data: mocks.drift, isLoading: false, isError: false };
        }
        return { data: undefined, isLoading: false, isError: false };
      },
      useMutation: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
    },
  };
});

vi.mock("../api/queries", async () => {
  const actual = await vi.importActual<typeof import("../api/queries")>("../api/queries");
  return {
    ...actual,
    useSystematicAgentsQuery: () => ({
      data: mocks.agentsStatus ? { status: mocks.agentsStatus } : undefined,
      isLoading: false,
      isError: false,
    }),
  };
});

const decision = (decided: string, spus: number, values: Record<string, number>) => ({
  decided,
  version: 2,
  trained: "2026-11-01",
  weights: { SPUS: spus, HLAL: 1 - spus - 0.1, cash: 0.1 },
  base: { SPUS: 0.3, HLAL: 0.3, cash: 0.4 },
  values: Object.fromEntries(
    Object.entries(values).map(([group, value]) => [group, { SPUS: value, HLAL: -value, cash: 0 }]),
  ),
  inputs: Object.fromEntries(Object.keys(values).map((group) => [group, { SPUS: 1, HLAL: -1 }])),
  residual: 0,
});

const explanations = {
  algorithm: "ppo",
  version: 2,
  assets: ["SPUS", "HLAL", "cash"],
  groups: ["ret_5", "sma_30", "held"],
  decisions: [
    decision("2026-11-05", 0.6, { ret_5: 0.25, sma_30: 0.1, held: -0.05 }),
    decision("2026-11-04", 0.3, { ret_5: 0, sma_30: 0, held: 0 }),
  ],
  overall: null,
  across: {},
  unexplained: 0,
} as unknown as Explanations;

describe("drift retraining status", () => {
  const baseAgent: AgentsStatus["agents"][number] = {
    algorithm: "a2c",
    model: null,
    days: 0,
    first: null,
    last: null,
    sharpe: null,
    target: {},
    unexplained: 0,
    retrain_pending: false,
    challenger: {
      version: 3,
      trained: "2027-01-11",
      days: 2,
      needed: 30,
      sharpe: 0.3,
      champion_sharpe: 0.7,
    },
  };
  const status: AgentsStatus = {
    enabled: true,
    busy: null,
    agents: [baseAgent],
    ensemble: {},
    ensemble_sharpe: null,
  };
  const stream = { name: "ai-a2c", kind: "agent" };

  it("distinguishes a rule with no trainable model from an agent under evaluation", () => {
    expect(driftRetrainingStatus({ name: "halal-etf-rotation", kind: "strategy" }, undefined)).toBe(
      "Rule-based strategy; no model to retrain.",
    );
    const text = driftRetrainingStatus(stream, status);
    expect(text).toContain("v3: 2/30 out-of-sample sessions");
    expect(text).toContain("Forward shadow evaluation");
    expect(text).not.toContain("within 30 minutes");
  });

  it("keeps unavailable, disabled and running agent states explicit", () => {
    expect(driftRetrainingStatus(stream, undefined)).toBe("Retraining status unavailable.");
    expect(driftRetrainingStatus(stream, { ...status, enabled: false })).toContain(
      "AI agents are disabled",
    );
    expect(driftRetrainingStatus(stream, { ...status, busy: "a2c" })).toContain(
      "Agent update running",
    );
  });

  it("handles ensemble, retrain_pending, missing model, and active model states accurately", () => {
    expect(driftRetrainingStatus({ name: "ai-ensemble", kind: "ensemble" }, status)).toBe(
      "RL ensemble; retraining applies per component agent.",
    );
    expect(driftRetrainingStatus({ name: "ai-ppo", kind: "agent" }, status)).toBe(
      "No matching agent found.",
    );

    const challengerQueued: AgentsStatus = {
      ...status,
      agents: [{ ...baseAgent, retrain_pending: true }],
    };
    expect(driftRetrainingStatus(stream, challengerQueued)).toBe(
      "v3: 2/30 out-of-sample sessions. Forward shadow evaluation. Retrain queued after evaluation.",
    );

    const queuedOnly: AgentsStatus = {
      ...status,
      agents: [{ ...baseAgent, challenger: null, retrain_pending: true }],
    };
    expect(driftRetrainingStatus(stream, queuedOnly)).toBe("Retrain queued for next agent check.");

    const noActiveModel: AgentsStatus = {
      ...status,
      agents: [{ ...baseAgent, challenger: null, retrain_pending: false, model: null }],
    };
    expect(driftRetrainingStatus(stream, noActiveModel)).toBe(
      "No active admitted model (awaiting next window or manual retrain).",
    );

    const activeModel: AgentsStatus = {
      ...status,
      agents: [
        {
          ...baseAgent,
          challenger: null,
          retrain_pending: false,
          model: {
            algorithm: "a2c",
            trained: "2026-12-01",
            first: "2024-01-01",
            last: "2026-12-01",
            days: 500,
            seed: 1,
            timesteps: 50_000,
            in_sample_sharpe: 0.9,
            version: 4,
            explained: true,
          },
        },
      ],
    };
    expect(driftRetrainingStatus(stream, activeModel)).toBe("No challenger evaluation reported.");
  });
});

describe("DriftBanner", () => {
  afterEach(() => {
    cleanup();
    mocks.drift = undefined;
    mocks.agentsStatus = undefined;
  });

  function makeDrift(streams: DriftStatus["streams"]): DriftStatus {
    return {
      action: "act",
      threshold: 0.25,
      significance: 0.01,
      scale: 0.5,
      hold_days: 30,
      baseline_days: 500,
      started: "2026-11-03",
      checked: "2026-12-29T13:50:49Z",
      streams,
      recorded: [],
    };
  }

  function makeStream(
    name: string,
    kind: string,
    until: string | null,
    adverseTime?: string,
  ): DriftStatus["streams"][number] {
    return {
      name,
      kind,
      monitored: true,
      note: "",
      days: 770,
      first: "2024-01-01",
      last: "2026-12-28",
      distance: 0.4,
      scale: until ? 0.5 : 1,
      until,
      events: adverseTime
        ? [
            {
              stream: name,
              time: adverseTime,
              kind: "volatility",
              adverse: true,
              distance: 0.4,
              p_value: 0.001,
              window: 30,
            },
          ]
        : [],
    };
  }

  function makeAgent(
    overrides: Partial<AgentsStatus["agents"][number]> = {},
  ): AgentsStatus["agents"][number] {
    return {
      algorithm: "a2c",
      model: null,
      days: 770,
      first: "2024-01-01",
      last: "2026-12-28",
      sharpe: null,
      target: {},
      unexplained: 0,
      challenger: null,
      retrain_pending: false,
      ...overrides,
    };
  }

  function renderBanner() {
    const client = new QueryClient();
    return render(createElement(QueryClientProvider, { client }, createElement(DriftBanner)));
  }

  it("does not append retraining asked on strategy-only drift cuts", () => {
    mocks.drift = makeDrift([makeStream("halal-etf-rotation", "strategy", "2027-01-23")]);
    mocks.agentsStatus = {
      enabled: true,
      busy: null,
      agents: [makeAgent()],
      ensemble: {},
      ensemble_sharpe: null,
    };

    const { container } = renderBanner();
    expect(screen.getByText("Drift · Sized down: halal-etf-rotation")).toBeInTheDocument();
    expect(container.textContent).not.toContain("retraining asked");
    expect(container.querySelector(".bp6-intent-danger")).toBeInTheDocument();
  });

  it("reports failed OOS admission when cut agent has model: null, days > 0, and retrain_pending: false", () => {
    mocks.drift = makeDrift([
      makeStream("halal-etf-rotation", "strategy", "2027-01-23"),
      makeStream("ai-a2c", "agent", "2027-01-13"),
    ]);
    mocks.agentsStatus = {
      enabled: true,
      busy: null,
      agents: [makeAgent({ model: null, days: 770, retrain_pending: false, challenger: null })],
      ensemble: {},
      ensemble_sharpe: null,
    };

    const { container } = renderBanner();
    expect(
      screen.getByText(
        "Drift · Sized down: halal-etf-rotation, ai-a2c; no active model (failed OOS admission)",
      ),
    ).toBeInTheDocument();
    expect(container.textContent).not.toContain("retraining asked");
  });

  it("reports no active model without OOS admission failure when days === 0", () => {
    mocks.drift = makeDrift([makeStream("ai-a2c", "agent", "2027-01-13")]);
    mocks.agentsStatus = {
      enabled: true,
      busy: null,
      agents: [makeAgent({ model: null, days: 0, retrain_pending: false, challenger: null })],
      ensemble: {},
      ensemble_sharpe: null,
    };

    renderBanner();
    expect(screen.getByText("Drift · Sized down: ai-a2c; no active model")).toBeInTheDocument();
  });

  it("reports retrain queued when cut agent has retrain_pending: true", () => {
    mocks.drift = makeDrift([
      makeStream("halal-etf-rotation", "strategy", "2027-01-23"),
      makeStream("ai-a2c", "agent", "2027-01-13"),
    ]);
    mocks.agentsStatus = {
      enabled: true,
      busy: null,
      agents: [makeAgent({ model: null, retrain_pending: true })],
      ensemble: {},
      ensemble_sharpe: null,
    };

    renderBanner();
    expect(
      screen.getByText("Drift · Sized down: halal-etf-rotation, ai-a2c; retrain queued"),
    ).toBeInTheDocument();
  });

  it("reports retraining in progress when cut agent is busy without an admitted model or with retrain_pending", () => {
    mocks.drift = makeDrift([
      makeStream("halal-etf-rotation", "strategy", "2027-01-23"),
      makeStream("ai-a2c", "agent", "2027-01-13"),
    ]);
    mocks.agentsStatus = {
      enabled: true,
      busy: "a2c",
      agents: [makeAgent({ model: null, retrain_pending: true })],
      ensemble: {},
      ensemble_sharpe: null,
    };

    renderBanner();
    expect(
      screen.getByText("Drift · Sized down: halal-etf-rotation, ai-a2c; retraining in progress"),
    ).toBeInTheDocument();
  });

  it("reports challenger in shadow evaluation when cut agent has an active challenger", () => {
    mocks.drift = makeDrift([
      makeStream("halal-etf-rotation", "strategy", "2027-01-23"),
      makeStream("ai-a2c", "agent", "2027-01-13"),
    ]);
    mocks.agentsStatus = {
      enabled: true,
      busy: null,
      agents: [
        makeAgent({
          challenger: {
            version: 5,
            trained: "2027-01-10",
            days: 3,
            needed: 30,
            sharpe: 0.4,
            champion_sharpe: 0.2,
          },
          retrain_pending: false,
        }),
      ],
      ensemble: {},
      ensemble_sharpe: null,
    };

    renderBanner();
    expect(
      screen.getByText(
        "Drift · Sized down: halal-etf-rotation, ai-a2c; challenger in shadow evaluation",
      ),
    ).toBeInTheDocument();
  });

  it("preserves recent adverse drift warning and clean drift success states", () => {
    const recentIso = new Date(Date.now() - 2 * 86_400_000).toISOString();
    mocks.drift = makeDrift([makeStream("halal-etf-rotation", "strategy", null, recentIso)]);
    const { container, rerender } = renderBanner();
    expect(
      screen.getByText("Drift · Adverse change in the last 30 days: halal-etf-rotation"),
    ).toBeInTheDocument();
    expect(container.querySelector(".bp6-intent-warning")).toBeInTheDocument();

    mocks.drift = makeDrift([makeStream("halal-etf-rotation", "strategy", null)]);
    rerender(
      createElement(QueryClientProvider, { client: new QueryClient() }, createElement(DriftBanner)),
    );
    expect(screen.getByText("Drift · No adverse drift in the last 30 days")).toBeInTheDocument();
    expect(container.querySelector(".bp6-intent-success")).toBeInTheDocument();
  });
});

describe("signals from decisions", () => {
  it("turns a change of weight into buy, sell or hold, newest first", () => {
    const found = signalsOf(explanations);
    expect(found.map((signal) => [signal.decided, signal.symbol, signal.direction])).toEqual([
      ["2026-11-05", "HLAL", "Sell"],
      ["2026-11-05", "SPUS", "Buy"],
      ["2026-11-04", "HLAL", "Hold"],
      ["2026-11-04", "SPUS", "Hold"],
    ]);
    expect(found[1]?.change).toBeCloseTo(0.3);
  });

  it("builds the waterfall from the baseline, largest push first, ending at the weight", () => {
    const bars = waterfall(explanations.decisions[0] as never, "SPUS");
    expect(bars.map((bar) => bar.label)).toEqual([
      "5-day return",
      "Price vs 30-day average",
      "Weights already held",
    ]);
    expect(bars[0]?.start).toBeCloseTo(0.3);
    expect(bars.at(-1)?.end).toBeCloseTo(0.6);
  });

  it("folds the smallest pushes into one bar", () => {
    const many = decision("d", 0.5, {
      a: 0.1,
      b: 0.09,
      c: 0.08,
      d: 0.07,
      e: 0.06,
      f: 0.05,
      g: 0.04,
      h: 0.03,
      i: -0.02,
      j: 0.01,
    });
    const bars = waterfall(many as never, "SPUS", 8);
    expect(bars).toHaveLength(9);
    expect(bars.at(-1)?.label).toBe("2 other features");
    expect(bars.at(-1)?.value).toBeCloseTo(-0.01);
  });

  it("writes what pushed the weight up and what held it back", () => {
    const [, buy] = signalsOf(explanations);
    expect(buy && narrative(buy, explanations)).toBe(
      "On 2026-11-05 PPO raised SPUS to 60.0%, against an average of 30.0%. Pushed up by 5-day return (+25.0 points) and price vs 30-day average (+10.0 points). Held back by weights already held (−5.0 points).",
    );
  });

  it("gives a percentile only with enough history", () => {
    expect(percentile([1, 2, 3], 2)).toBeNull();
    const values = Array.from({ length: MIN_HISTORY }, (_, index) => index);
    expect(percentile(values, 4.5)).toBe(0.5);
  });
});

describe("order book and strategies", () => {
  it("sums the depth level by level", () => {
    expect(
      cumulative([
        { price: 10, size: 1 },
        { price: 9, size: 2 },
      ]),
    ).toEqual([
      [10, 1],
      [9, 3],
    ]);
  });

  it("names a strategy's standing and shows parameters in words", () => {
    const item = {
      spec: { name: "halal-etf-trend" },
      active: true,
      research: {},
      streak: 0,
    } as never;
    expect(standing(item, { mode: "paper", paused: [] } as never)).toBe("Paper");
    expect(standing(item, undefined)).toBe("Mode unverified");
    expect(standing(item, { mode: "off" } as never)).toBe("Selected");
    expect(standing(item, { mode: "paper", paused: ["halal-etf-trend"] } as never)).toBe("Paused");
    expect(
      standing({ ...(item as object), active: false, streak: 4 } as never, { paused: [] } as never),
    ).toBe("Passing 4 of 10 days");
    expect(shown("next_open")).toBe("Next open");
    expect(shown(true)).toBe("Yes");
    expect(shown(["SPUS", "HLAL"])).toBe("SPUS, HLAL");
  });
});
