import type { components } from "../../api/schema";
import {
  type Account,
  type Decision,
  type ProtectionIssue,
  protectionGroups,
  protectionIssues,
  type Readiness,
} from "./model";

type Position = components["schemas"]["Position"];
type Limits = components["schemas"]["RiskLimits"];

export type PositionSort = "largest" | "gainers" | "losers";
export type DecisionFilter = "all" | "approved" | "declined";
export type UsageStatus = "ok" | "warn" | "breach";

export interface AllocationSegment {
  id: string;
  label: string;
  value: number;
  share: number;
  kind: "holding" | "other" | "cash";
}

export interface PortfolioAllocation {
  invested: number;
  cash: number;
  total: number;
  cashShare: number;
  investedShare: number;
  weightsBySymbol: Record<string, number>;
  segments: AllocationSegment[];
}

export interface LimitUsage {
  used: number;
  limit: number;
  ratio: number;
  status: UsageStatus;
  subject: string;
}

export interface RiskUsageMap {
  position_share?: LimitUsage;
  daily_loss?: LimitUsage;
}

export interface DecisionHighlights {
  approved: boolean;
  riskTone: "success" | "danger" | "neutral";
  riskLabel: string;
  shariahTone: "success" | "danger" | "neutral";
  shariahLabel: string;
  strategy: string;
  regime?: string;
  confidence?: number;
  uncertainty?: number;
  primaryReason?: string;
  evidenceCount: number;
}

export function sortPositions(positions: Position[], sort: PositionSort): Position[] {
  const copy = [...positions];
  if (sort === "gainers") {
    return copy.sort(
      (a, b) =>
        (b.unrealized_plpc ?? -Infinity) - (a.unrealized_plpc ?? -Infinity) ||
        b.unrealized_pl - a.unrealized_pl,
    );
  }
  if (sort === "losers") {
    return copy.sort(
      (a, b) =>
        (a.unrealized_plpc ?? Infinity) - (b.unrealized_plpc ?? Infinity) ||
        a.unrealized_pl - b.unrealized_pl,
    );
  }
  return copy.sort((a, b) => Math.abs(b.market_value) - Math.abs(a.market_value));
}

export function portfolioAllocation(
  account: Account | undefined,
  positions: Position[] | undefined,
): PortfolioAllocation | undefined {
  if (!positions) return undefined;
  const sorted = sortPositions(positions, "largest");
  const invested = sorted.reduce((sum, item) => sum + Math.max(0, Math.abs(item.market_value)), 0);
  const cash = Math.max(0, account?.cash ?? 0);
  const total = Math.max(account?.equity ?? 0, invested + cash);
  if (total <= 0) {
    return {
      invested: 0,
      cash: 0,
      total: 0,
      cashShare: 0,
      investedShare: 0,
      weightsBySymbol: {},
      segments: [],
    };
  }

  const weightsBySymbol: Record<string, number> = {};
  for (const pos of sorted) {
    weightsBySymbol[pos.symbol] = Math.max(0, Math.abs(pos.market_value)) / total;
  }

  const segments: AllocationSegment[] = [];
  const top = sorted.slice(0, 4);
  for (const pos of top) {
    const val = Math.max(0, Math.abs(pos.market_value));
    if (val <= 0) continue;
    segments.push({
      id: pos.symbol,
      label: pos.symbol,
      value: val,
      share: val / total,
      kind: "holding",
    });
  }
  const restValue = sorted
    .slice(4)
    .reduce((sum, pos) => sum + Math.max(0, Math.abs(pos.market_value)), 0);
  if (restValue > 0) {
    segments.push({
      id: "__other__",
      label: `Other (${sorted.length - 4})`,
      value: restValue,
      share: restValue / total,
      kind: "other",
    });
  }
  if (cash > 0) {
    segments.push({
      id: "__cash__",
      label: "Cash",
      value: cash,
      share: cash / total,
      kind: "cash",
    });
  }

  return {
    invested,
    cash,
    total,
    cashShare: cash / total,
    investedShare: invested / total,
    weightsBySymbol,
    segments,
  };
}

function usageStatus(ratio: number): UsageStatus {
  if (ratio > 1) return "breach";
  if (ratio >= 0.8) return "warn";
  return "ok";
}

export function riskUtilization(
  account: Account | undefined,
  positions: Position[] | undefined,
  limits: Pick<Limits, "position_share" | "daily_loss"> | undefined,
): RiskUsageMap {
  if (!account || !limits || account.equity <= 0) return {};
  const result: RiskUsageMap = {};

  if (positions && limits.position_share > 0) {
    const largest = sortPositions(positions, "largest")[0];
    const used = largest ? Math.abs(largest.market_value) / account.equity : 0;
    const ratio = used / limits.position_share;
    result.position_share = {
      used,
      limit: limits.position_share,
      ratio,
      status: usageStatus(ratio),
      subject: largest ? `Largest: ${largest.symbol}` : "No open holdings",
    };
  }

  if (limits.daily_loss > 0) {
    const base = account.last_equity > 0 ? account.last_equity : account.equity;
    const loss = Math.max(0, -account.day_pl);
    const used = base > 0 ? loss / base : 0;
    const ratio = used / limits.daily_loss;
    result.daily_loss = {
      used,
      limit: limits.daily_loss,
      ratio,
      status: usageStatus(ratio),
      subject: account.day_pl >= 0 ? "Up or flat today" : "Loss today",
    };
  }

  return result;
}

export function filterDecisions(decisions: Decision[], filter: DecisionFilter): Decision[] {
  if (filter === "all") return decisions;
  if (filter === "approved") {
    return decisions.filter((d) => d.action === "authorize" && d.authorized);
  }
  return decisions.filter((d) => !(d.action === "authorize" && d.authorized));
}

export function decisionHighlights(decision: Decision): DecisionHighlights {
  const approved = decision.action === "authorize" && decision.authorized;
  const riskApproved = decision.risk_assessment?.approved;
  const shariahAllowed = decision.shariah_assessment?.allowed;

  const riskTone =
    riskApproved === true ? "success" : riskApproved === false ? "danger" : "neutral";
  const riskLabel =
    riskApproved === true
      ? "Risk passed"
      : riskApproved === false
        ? "Risk blocked"
        : "Risk unverified";

  const shariahTone =
    shariahAllowed === true ? "success" : shariahAllowed === false ? "danger" : "neutral";
  const shariahLabel =
    shariahAllowed === true
      ? "Shariah eligible"
      : shariahAllowed === false
        ? "Shariah blocked"
        : "Shariah unverified";

  const primaryReason =
    decision.risk_assessment?.reasons?.[0] ??
    (shariahAllowed === false ? decision.shariah_assessment?.rationale : undefined) ??
    (decision.explanation || undefined);

  const evidenceCount = Array.isArray(decision.evidence_refs) ? decision.evidence_refs.length : 0;

  const rawRegime = decision.market_regime;
  const regime =
    typeof rawRegime === "string"
      ? rawRegime
      : rawRegime && typeof rawRegime === "object"
        ? [rawRegime.dominant_regime, rawRegime.volatility_state].filter(Boolean).join(" · ") ||
          undefined
        : undefined;

  return {
    approved,
    riskTone,
    riskLabel,
    shariahTone,
    shariahLabel,
    strategy: decision.strategy || "Unattributed",
    regime,
    confidence: typeof decision.confidence === "number" ? decision.confidence : undefined,
    uncertainty: typeof decision.uncertainty === "number" ? decision.uncertainty : undefined,
    primaryReason,
    evidenceCount,
  };
}

export interface SplitProtectionResult {
  reportedGroups: Array<(typeof protectionGroups)[number] & { issues: ProtectionIssue[] }>;
  unreportedChecks: ProtectionIssue[];
}

const stateRank: Record<ProtectionIssue["state"], number> = {
  blocked: 0,
  degraded: 1,
  unknown: 2,
  clear: 3,
};

export function splitProtectionIssues(readiness: Readiness): SplitProtectionResult {
  const issues = protectionIssues(readiness);
  const reported = issues.filter((item) => item.reported);
  const unreportedChecks = issues.filter((item) => !item.reported);
  const assigned = new Set<string>(protectionGroups.flatMap((group) => [...group.names]));

  const reportedGroups = protectionGroups
    .map((group) => ({
      ...group,
      issues: reported.filter(
        (issue) =>
          (group.names as readonly string[]).includes(issue.name) ||
          (group.id === "service" && !assigned.has(issue.name)),
      ),
    }))
    .filter((group) => group.issues.length > 0)
    .sort(
      (a, b) => stateRank[a.issues[0]?.state ?? "clear"] - stateRank[b.issues[0]?.state ?? "clear"],
    );

  return { reportedGroups, unreportedChecks };
}
