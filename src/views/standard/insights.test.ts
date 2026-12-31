import { describe, expect, it } from "vitest";
import type { components } from "../../api/schema";
import {
  decisionHighlights,
  filterDecisions,
  portfolioAllocation,
  riskUtilization,
  sortPositions,
  splitProtectionIssues,
} from "./insights";
import type { Account, Decision, Readiness } from "./model";

type Position = components["schemas"]["Position"];

const sampleAccount: Account = {
  status: "ACTIVE",
  currency: "USD",
  equity: 100_000,
  last_equity: 100_000,
  cash: 40_000,
  buying_power: 40_000,
  trading_blocked: false,
  paper: true,
  paper_verified: true,
  day_pl: -1_800,
  day_pl_pct: -1.8,
};

const makePosition = (symbol: string, market_value: number, unrealized_pl: number, plpc: number) =>
  ({
    symbol,
    qty: 10,
    side: "long",
    avg_entry_price: 100,
    current_price: 100,
    market_value,
    cost_basis: market_value - unrealized_pl,
    unrealized_pl,
    unrealized_plpc: plpc,
    change_today: 0,
  }) as unknown as Position;

describe("standard experience pure insights", () => {
  it("computes portfolio allocation segments and per-symbol weights cleanly", () => {
    const positions = [
      makePosition("AAPL", 25_000, 1_200, 0.05),
      makePosition("SPUS", 15_000, 450, 0.03),
      makePosition("HLAL", 10_000, -200, -0.02),
      makePosition("MSFT", 6_000, 300, 0.05),
      makePosition("NVDA", 4_000, 800, 0.25),
    ];
    const alloc = portfolioAllocation(sampleAccount, positions);
    expect(alloc).toBeDefined();
    expect(alloc?.invested).toBe(60_000);
    expect(alloc?.cash).toBe(40_000);
    expect(alloc?.weightsBySymbol.AAPL).toBeCloseTo(0.25, 4);
    expect(alloc?.weightsBySymbol.NVDA).toBeCloseTo(0.04, 4);
    expect(alloc?.segments.map((s) => s.id)).toEqual([
      "AAPL",
      "SPUS",
      "HLAL",
      "MSFT",
      "__other__",
      "__cash__",
    ]);
    expect(alloc?.segments.find((s) => s.id === "__other__")?.label).toBe("Other (1)");
  });

  it("sorts positions by largest value, gainers, and losers without mutating input", () => {
    const positions = [
      makePosition("SPUS", 15_000, 450, 0.03),
      makePosition("AAPL", 25_000, -500, -0.02),
      makePosition("NVDA", 5_000, 800, 0.19),
    ];
    expect(sortPositions(positions, "largest").map((p) => p.symbol)).toEqual([
      "AAPL",
      "SPUS",
      "NVDA",
    ]);
    expect(sortPositions(positions, "gainers").map((p) => p.symbol)).toEqual([
      "NVDA",
      "SPUS",
      "AAPL",
    ]);
    expect(sortPositions(positions, "losers").map((p) => p.symbol)).toEqual([
      "AAPL",
      "SPUS",
      "NVDA",
    ]);
    expect(positions[0]?.symbol).toBe("SPUS");
  });

  it("computes risk limit utilization states (ok, warn, breach) accurately", () => {
    const positions = [makePosition("AAPL", 12_000, 200, 0.017)];
    const usage = riskUtilization(sampleAccount, positions, {
      position_share: 0.1,
      daily_loss: 0.02,
    });
    expect(usage.position_share?.used).toBeCloseTo(0.12, 4);
    expect(usage.position_share?.status).toBe("breach");
    expect(usage.position_share?.subject).toBe("Largest: AAPL");
    expect(usage.daily_loss?.used).toBeCloseTo(0.018, 4);
    expect(usage.daily_loss?.status).toBe("warn");
  });

  it("filters decisions and extracts plain-English highlights", () => {
    const approved = {
      id: "1",
      instrument: "SPUS",
      as_of: "2026-12-29T10:00:00Z",
      action: "authorize",
      authorized: true,
      strategy: "halal-etf-trend",
      explanation: "Trend confirmed",
      confidence: 0.84,
      uncertainty: 0.14,
      market_regime: {
        dominant_regime: "trending",
        volatility_state: "low",
      },
      evidence_refs: ["ref-1", "ref-2"],
      risk_assessment: { approved: true, reasons: [] },
      shariah_assessment: { allowed: true, rationale: "AAOIFI pass" },
    } as unknown as Decision;
    const declined = {
      id: "2",
      instrument: "MSFT",
      as_of: "2026-12-29T10:05:00Z",
      action: "reject",
      authorized: false,
      strategy: "quality-momentum",
      explanation: "High uncertainty",
      risk_assessment: { approved: false, reasons: ["Exceeds uncertainty cap"] },
      shariah_assessment: { allowed: true, rationale: "AAOIFI pass" },
    } as unknown as Decision;

    expect(filterDecisions([approved, declined], "approved")).toHaveLength(1);
    expect(filterDecisions([approved, declined], "declined")).toHaveLength(1);
    expect(decisionHighlights(approved)).toMatchObject({
      approved: true,
      riskLabel: "Risk passed",
      shariahLabel: "Shariah eligible",
      regime: "trending · low",
      evidenceCount: 2,
    });
    expect(decisionHighlights(declined)).toMatchObject({
      approved: false,
      riskLabel: "Risk blocked",
      primaryReason: "Exceeds uncertainty cap",
    });
  });

  it("separates backend-reported blocking issues from unreported checks", () => {
    const readiness: Readiness = {
      state: "blocked",
      authorization_verified: false,
      checked_at: "2026-12-29T10:00:00Z",
      reasons: ["Shariah screening stale"],
      checks: [
        {
          name: "Automation mode",
          state: "blocked",
          detail: "dry-run",
          required_for_practice: true,
        },
        {
          name: "Shariah evidence",
          state: "blocked",
          detail: "Refresh overdue",
          required_for_practice: true,
        },
        {
          name: "Cash and long-only account",
          state: "clear",
          detail: "Verified",
          required_for_practice: true,
        },
      ],
    };
    const split = splitProtectionIssues(readiness);
    expect(split.reportedGroups).toHaveLength(1);
    expect(split.reportedGroups[0]?.id).toBe("data");
    expect(split.reportedGroups[0]?.issues.map((i) => i.name)).toEqual(["Shariah evidence"]);
    expect(split.unreportedChecks.length).toBeGreaterThan(0);
    expect(split.unreportedChecks.every((c) => !c.reported)).toBe(true);
  });
});
