export type ActionSeverity = "critical" | "warning" | "info";

export interface DeskActionItem {
  id: string;
  severity: ActionSeverity;
  title: string;
  detail: string;
  actionLabel: string;
  route?: string;
  symbol?: string;
}

export interface ActionPresentation {
  title: string;
  detail: string;
  technicalDetail?: string;
}

export interface ActionInboxInput {
  killState?: string;
  haltedReason?: string | null;
  dayPl?: number | null;
  lastEquity?: number | null;
  dailyLossLimit?: number | null;
  failingHoldings?: { symbol: string; reason: string }[];
  driftCutStreams?: { name: string; until?: string | null }[];
  reconciliationDiffs?: { symbol?: string; kind?: string }[];
  systemErrors?: { name: string; detail?: string }[];
  activeBreakers?: number;
  recentRejections?: number;
  nonCompliantImpacts?: {
    symbol: string;
    action_required: string;
    status?: string;
    rationale?: string;
  }[];
  technicalModelFailures?: { subject: string; reason: string }[];
}

const SEVERITY_RANK: Record<ActionSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

/**
 * Aggregates live account, compliance, drift, reconciliation, and system state
 * into a concise, prioritized decision queue for the Desk workspace.
 */
export function buildActionItems(input: ActionInboxInput): DeskActionItem[] {
  const items: DeskActionItem[] = [];

  if (input.haltedReason) {
    items.push({
      id: "kill-switch-halted",
      severity: "critical",
      title: "Trading halted by kill switch",
      detail: input.haltedReason,
      actionLabel: "Open Safety",
      route: "/risk",
    });
  } else if (input.killState && input.killState !== "normal") {
    const elevatedCritical = input.killState === "defensive" || input.killState === "flatten";
    items.push({
      id: `kill-state-${input.killState}`,
      severity: elevatedCritical ? "critical" : "warning",
      title: `Kill switch in ${input.killState} mode`,
      detail: elevatedCritical
        ? "New buys are blocked until drawdown recovers or you intervene."
        : "Position sizing is tightened as drawdown increases.",
      actionLabel: "Review Risk",
      route: "/risk",
    });
  }

  for (const holding of input.failingHoldings ?? []) {
    items.push({
      id: `compliance-${holding.symbol}`,
      severity: "critical",
      title: `${holding.symbol} failed Shariah screening`,
      detail: holding.reason || "Review holding and plan a compliant exit.",
      actionLabel: `Inspect ${holding.symbol}`,
      symbol: holding.symbol,
    });
  }

  const qtyDiffs = (input.reconciliationDiffs ?? []).filter(
    (diff) => !diff.kind || diff.kind === "quantity",
  );
  if (qtyDiffs.length > 0) {
    const symbols = qtyDiffs
      .map((d) => d.symbol)
      .filter((s): s is string => Boolean(s))
      .slice(0, 3)
      .join(", ");
    items.push({
      id: "reconciliation-diff",
      severity: "critical",
      title: `${qtyDiffs.length} position quantity mismatch${qtyDiffs.length === 1 ? "" : "es"}`,
      detail: symbols
        ? `Ledger differs from broker on ${symbols}.`
        : "Ledger quantities differ from broker records.",
      actionLabel: "Reconcile",
      route: "/reconciliation",
    });
  }

  if (
    input.dayPl != null &&
    input.lastEquity != null &&
    input.lastEquity > 0 &&
    input.dailyLossLimit != null &&
    input.dailyLossLimit > 0
  ) {
    const lossShare = Math.max(0, -input.dayPl / input.lastEquity);
    const utilization = lossShare / input.dailyLossLimit;
    if (utilization >= 0.75) {
      const breached = utilization >= 1;
      items.push({
        id: "daily-loss-threshold",
        severity: breached ? "critical" : "warning",
        title: breached ? "Daily loss limit reached" : "Approaching daily loss limit",
        detail: `Down ${(lossShare * 100).toFixed(2)}% today against ${(input.dailyLossLimit * 100).toFixed(1)}% cap.`,
        actionLabel: "View Risk",
        route: "/risk",
      });
    }
  }

  const cutCount = (input.driftCutStreams ?? []).length;
  if (cutCount > 0) {
    const names = (input.driftCutStreams ?? [])
      .map((s) => (s.until ? `${s.name} through ${s.until}` : s.name))
      .slice(0, 2)
      .join(", ");
    items.push({
      id: "drift-cut",
      severity: "warning",
      title: `${cutCount} strategy stream${cutCount === 1 ? "" : "s"} scaled down for drift`,
      detail: names
        ? `Safety holds on ${names}. Retraining does not release holds early.`
        : "Sizing automatically reduced for the configured drift hold.",
      actionLabel: "Inspect Signals",
      route: "/signals",
    });
  }

  const sysErrors = input.systemErrors ?? [];
  const firstError = sysErrors[0];
  if (firstError) {
    items.push({
      id: "system-errors",
      severity: "warning",
      title:
        sysErrors.length === 1
          ? `System check error: ${firstError.name}`
          : `${sysErrors.length} system health errors`,
      detail: firstError.detail || "Check trading node and market data feed status.",
      actionLabel: "Check System",
      route: "/system",
    });
  }

  if ((input.activeBreakers ?? 0) > 0) {
    const count = input.activeBreakers ?? 0;
    items.push({
      id: "active-breakers",
      severity: "critical",
      title: `${count} active risk breaker${count === 1 ? "" : "s"}`,
      detail: "Autonomous risk supervisor has tripped one or more execution breakers.",
      actionLabel: "Review Safety",
      route: "/risk",
    });
  }

  for (const impact of input.nonCompliantImpacts ?? []) {
    items.push({
      id: `shariah-impact-${impact.symbol}`,
      severity: impact.action_required === "liquidate" ? "critical" : "warning",
      title:
        impact.status === "unscreened"
          ? `${impact.symbol} missing Shariah verdict: freeze buys`
          : `${impact.symbol} Shariah action: ${impact.action_required.replaceAll("_", " ")}`,
      detail: impact.rationale || "Bi-temporal compliance verdict flags this held position.",
      actionLabel: `Inspect ${impact.symbol}`,
      symbol: impact.symbol,
    });
  }

  if ((input.recentRejections ?? 0) > 0) {
    const count = input.recentRejections ?? 0;
    items.push({
      id: "recent-rejections",
      severity: "warning",
      title: `${count} recently rejected or denied command${count === 1 ? "" : "s"}`,
      detail: "Rejected or failed in the last 24 hours. Inspect reasons in the Audit Log.",
      actionLabel: "Open Audit",
      route: "/audit",
    });
  }

  for (const model of input.technicalModelFailures ?? []) {
    items.push({
      id: `model-tech-fail-${model.subject}`,
      severity: "warning",
      title: `Model health blocked: ${model.subject}`,
      detail: model.reason || "Nightly check reported a technical failure; trading blocked.",
      actionLabel: "Review Automation",
      route: "/automation",
    });
  }

  return items.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
}

/** Plain-language summaries for the Standard home. Exact evidence stays available on demand. */
export function presentActionItem(
  item: DeskActionItem,
  audience: "standard" | "technical",
): ActionPresentation {
  if (audience === "technical") return { title: item.title, detail: item.detail };

  const title =
    item.id === "kill-switch-halted"
      ? "Safety stop is active"
      : item.id.startsWith("kill-state-")
        ? "Risk controls are limiting activity"
        : item.id.startsWith("compliance-")
          ? `${item.symbol ?? "A holding"} failed Shariah screening`
          : item.id === "reconciliation-diff"
            ? "Account positions do not match"
            : item.id === "drift-cut"
              ? "Strategy size was reduced after monitoring"
              : item.id === "system-errors"
                ? "System health needs attention"
                : item.id === "active-breakers"
                  ? "Risk protection has blocked activity"
                  : item.id.startsWith("shariah-impact-")
                    ? `Shariah review needed for ${item.symbol ?? "a holding"}`
                    : item.id === "recent-rejections"
                      ? "Recent requests were declined"
                      : item.id.startsWith("model-tech-fail-")
                        ? "A model check needs review"
                        : item.title;
  const detail =
    item.id === "kill-switch-halted"
      ? "The safety stop is active. Review its reported reason before changing automation."
      : item.id.startsWith("kill-state-")
        ? "Risk controls are limiting activity. Review the current limits and stop state."
        : item.id === "reconciliation-diff"
          ? "The broker and account records disagree. Compare them before taking action."
          : item.id === "drift-cut"
            ? "Recent behavior crossed a monitoring threshold, so position size was reduced. The reported hold remains in force."
            : item.id === "system-errors"
              ? "A system check reported an issue. Review the health page for its service and details."
              : item.id === "active-breakers"
                ? "An independent risk breaker is active. Review its cause and current restrictions."
                : item.id === "recent-rejections"
                  ? "Review the audit log for the reported reasons these requests were declined."
                  : item.id.startsWith("model-tech-fail-")
                    ? "A model health check reported a technical failure. Review the evidence before changing automation."
                    : item.detail;

  return {
    title,
    detail,
    ...(title !== item.title || detail !== item.detail
      ? { technicalDetail: `${item.title} — ${item.detail}` }
      : {}),
  };
}
