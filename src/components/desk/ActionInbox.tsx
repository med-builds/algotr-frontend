import { Button, Callout, Icon } from "@blueprintjs/core";
import { useMemo } from "react";
import { useNavigate } from "react-router";
import { api } from "../../api/client";
import {
  useAutomationQuery,
  useCommandCenterQuery,
  useComplianceHoldingsQuery,
  useComplianceImpactQuery,
  useLedgerReconciliationQuery,
  useModelsHealthQuery,
  useReadinessQuery,
  useSystemStatusQuery,
} from "../../api/queries";
import { useSymbolDrawer } from "../../shell/symbolDrawer";
import { SectionCard } from "../SectionCard";
import { StatusBadge } from "../StatusBadge";
import { type ActionSeverity, buildActionItems, presentActionItem } from "./actionInboxModel";

interface ActionInboxProps {
  dayPl?: number | null;
  lastEquity?: number | null;
  audience?: "standard" | "technical";
}

function severityToRiskBadge(severity: ActionSeverity): {
  value: "critical" | "warn" | "normal";
  label: string;
} {
  if (severity === "critical") return { value: "critical", label: "Critical" };
  if (severity === "warning") return { value: "warn", label: "Warning" };
  return { value: "normal", label: "Info" };
}

/**
 * Prioritized Attention Center ("Needs your decision") rendered on Desk & Command Center.
 * Reuses cached TanStack queries polled by the shell and renders non-color severity StatusBadges.
 */
export function ActionInbox({ dayPl, lastEquity, audience = "technical" }: ActionInboxProps) {
  const navigate = useNavigate();
  const openSymbol = useSymbolDrawer();

  const automation = useAutomationQuery();
  const status = useSystemStatusQuery();
  const cc = useCommandCenterQuery("SPUS", 10);
  const impact = useComplianceImpactQuery("AAOIFI_21");
  const holdings = useComplianceHoldingsQuery();
  const ledger = useLedgerReconciliationQuery();
  const modelsHealth = useModelsHealthQuery();
  const readiness = useReadinessQuery();
  const limits = api.useQuery("get", "/orders/limits", undefined, { staleTime: 60_000 });
  const drift = api.useQuery("get", "/drift/status", undefined, {
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const items = useMemo(() => {
    const failingHoldings = (holdings.data ?? [])
      .filter((item) => !item.screening.allowed)
      .map((item) => ({
        symbol: item.symbol,
        reason: item.screening.reason,
      }));

    const driftCutStreams = (drift.data?.streams ?? [])
      .filter((stream) => Boolean(stream.until))
      .map((stream) => ({ name: stream.name, until: stream.until }));

    const reconciliationDiffs = (ledger.data?.differences ?? []).map((diff) => ({
      symbol: diff.symbol,
      kind: diff.kind,
    }));

    const systemErrors = (status.data?.checks ?? [])
      .filter((check) => check.level === "error")
      .map((check) => ({ name: check.name, detail: check.detail }));

    const failingSet = new Set(failingHoldings.map((h) => h.symbol));
    const nonCompliantImpacts = (impact.data ?? [])
      .filter((item) => item.action_required !== "none" && !failingSet.has(item.symbol))
      .map((item) => ({
        symbol: item.symbol,
        action_required: item.action_required,
        status: item.status,
        rationale: item.rationale,
      }));

    const technicalModelFailures = (modelsHealth.data ?? [])
      .filter((m) => m.failure_type === "technical")
      .map((m) => ({ subject: m.subject, reason: m.reason }));

    return buildActionItems({
      killState: automation.data?.kill_state,
      haltedReason: automation.data?.halted,
      dayPl,
      lastEquity,
      dailyLossLimit: limits.data?.limits.daily_loss,
      failingHoldings,
      driftCutStreams,
      reconciliationDiffs,
      systemErrors,
      activeBreakers: cc.data?.active_breaker_count,
      recentRejections: cc.data?.recent_rejection_count,
      nonCompliantImpacts,
      technicalModelFailures,
    });
  }, [
    automation.data?.kill_state,
    automation.data?.halted,
    dayPl,
    lastEquity,
    limits.data?.limits.daily_loss,
    holdings.data,
    drift.data?.streams,
    ledger.data?.differences,
    status.data?.checks,
    cc.data?.active_breaker_count,
    cc.data?.recent_rejection_count,
    impact.data,
    modelsHealth.data,
  ]);

  const sources = [
    automation,
    status,
    cc,
    impact,
    holdings,
    ledger,
    modelsHealth,
    limits,
    drift,
    readiness,
  ];
  const backendOffline = sources.some((source) => source.isError);
  const checking = sources.some((source) => source.data == null);
  const incomplete =
    backendOffline ||
    checking ||
    !status.data?.checks?.length ||
    !cc.data?.evidence ||
    dayPl == null ||
    lastEquity == null;

  if (items.length === 0) {
    if (backendOffline) {
      return (
        <section
          className="action-inbox-clear action-inbox-offline"
          role="status"
          aria-label="Attention center status"
        >
          <StatusBadge kind="connectivity" value="unavailable" label="Incomplete" compact />
          <span className="grow">
            Some safety checks are unavailable. Review system health before assuming conditions are
            clear.
          </span>
          <Button small outlined icon="pulse" onClick={() => navigate("/system")}>
            System health
          </Button>
        </section>
      );
    }
    if (incomplete) {
      return (
        <section className="action-inbox-clear" role="status" aria-label="Attention center status">
          <Icon icon="time" size={16} aria-hidden="true" />
          <span>Awaiting complete risk, Shariah and reconciliation information.</span>
        </section>
      );
    }
    return (
      <section className="action-inbox-clear" role="status" aria-label="Attention center status">
        <StatusBadge kind="risk" value="unknown" label="Review readiness" compact />
        <span>
          No additional operator actions identified. Check consolidated readiness for blockers and
          unknown evidence.
        </span>
      </section>
    );
  }

  const criticalCount = items.filter((item) => item.severity === "critical").length;

  return (
    <SectionCard
      id="action-inbox"
      title="Needs attention"
      info="Prioritized risk, Shariah, drift, and execution items requiring operator awareness."
      tone={criticalCount > 0 ? "warn" : "default"}
      className="action-inbox"
      badge={
        <div className="m3-badge-row">
          <StatusBadge
            kind="risk"
            value={criticalCount > 0 ? "critical" : "warn"}
            label={criticalCount > 0 ? `${criticalCount} critical` : `${items.length} attention`}
            compact
          />
        </div>
      }
    >
      {incomplete ? (
        <Callout compact intent="warning">
          Some checks are unavailable or still loading. This list may be incomplete.
        </Callout>
      ) : null}
      <ul className="action-inbox-list">
        {items.map((item) => {
          const riskBadge = severityToRiskBadge(item.severity);
          const presentation = presentActionItem(item, audience);
          return (
            <li key={item.id} className="action-inbox-row">
              <StatusBadge kind="risk" value={riskBadge.value} label={riskBadge.label} compact />
              <div className="action-inbox-copy">
                <strong className="action-inbox-title">{presentation.title}</strong>
                <span className="muted">{presentation.detail}</span>
                {presentation.technicalDetail && (
                  <details className="action-inbox-evidence">
                    <summary>Technical evidence</summary>
                    <p className="muted">{presentation.technicalDetail}</p>
                  </details>
                )}
              </div>
              <Button
                small
                outlined
                intent={item.severity === "critical" ? "danger" : "none"}
                onClick={() => {
                  if (item.symbol) openSymbol(item.symbol);
                  else if (item.route) navigate(item.route);
                }}
              >
                {item.actionLabel}
              </Button>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
