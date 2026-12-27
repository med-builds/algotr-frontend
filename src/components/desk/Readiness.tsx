import { Link } from "react-router";
import { api } from "../../api/client";
import {
  useAutomationQuery,
  useCommandCenterQuery,
  useComplianceHoldingsQuery,
  useComplianceImpactQuery,
  useFreshnessQuery,
  useModelsHealthQuery,
  useSystemConnectionQuery,
  useSystemStatusQuery,
} from "../../api/queries";
import { useNodeHeartbeat } from "../NodeHeartbeat";
import { SectionCard } from "../SectionCard";
import { StatusBadge } from "../StatusBadge";
import {
  type CheckState,
  observed,
  type ReadinessCheck,
  summarizeReadiness,
} from "./readinessModel";

const LABELS: Record<CheckState, string> = {
  clear: "No reported issue",
  review: "Review",
  issue: "Issue reported",
  unknown: "Not verified",
};

function Badge({ state }: { state: CheckState }) {
  return (
    <StatusBadge
      kind="risk"
      value={
        state === "clear"
          ? "normal"
          : state === "issue"
            ? "critical"
            : state === "review"
              ? "warn"
              : "unknown"
      }
      label={LABELS[state]}
      compact
    />
  );
}

/** A read-only summary of observed checks, not a decision or execution authorization. */
export function Readiness({ detailed = false }: { detailed?: boolean }) {
  const automation = observed(useAutomationQuery());
  const command = observed(useCommandCenterQuery());
  const holdings = observed(useComplianceHoldingsQuery());
  const impact = observed(useComplianceImpactQuery("AAOIFI_21"));
  const freshness = observed(useFreshnessQuery());
  const connection = observed(useSystemConnectionQuery());
  const status = observed(useSystemStatusQuery());
  const node = useNodeHeartbeat();
  const models = observed(useModelsHealthQuery());
  const drift = observed(
    api.useQuery("get", "/drift/status", undefined, { staleTime: 30_000, refetchInterval: 60_000 }),
  );
  const quality = observed(
    api.useQuery(
      "get",
      "/data-quality",
      { params: { query: { limit: 50 } } },
      { staleTime: 30_000, refetchInterval: 60_000 },
    ),
  );

  const checks: ReadinessCheck[] = [];
  const add = (label: string, state: CheckState, detail: string, to: string) => {
    checks.push({ label, state, detail, to });
  };

  const halt = automation?.halted || command?.evidence?.halted;
  const breakerCount = command?.active_breaker_count;
  const killState = automation?.kill_state;
  const riskIssue =
    Boolean(halt) ||
    (breakerCount != null && breakerCount > 0) ||
    killState === "defensive" ||
    killState === "flatten";
  add(
    "Risk breakers",
    riskIssue
      ? "issue"
      : breakerCount == null || !killState || !command?.evidence
        ? "unknown"
        : killState !== "normal"
          ? "review"
          : "clear",
    halt
      ? "Trading halt reported."
      : breakerCount == null || !killState
        ? "Awaiting breaker and automation status."
        : `${breakerCount} active breakers · ${killState}`,
    "/risk",
  );

  const flagged = holdings?.filter((item) => !item.screening.allowed).length;
  const actions = impact?.filter((item) => !item.allowed || item.action_required !== "none").length;
  add(
    "Shariah holdings",
    (flagged ?? 0) > 0 || (actions ?? 0) > 0
      ? "issue"
      : flagged == null || actions == null
        ? "unknown"
        : "clear",
    flagged == null || actions == null
      ? "One or more compliance checks unavailable."
      : `${flagged} flagged holdings · ${actions} verdict actions`,
    "/compliance",
  );

  const feedError = freshness?.feeds?.some((feed) => feed.level === "error");
  const feedWarning = freshness?.feeds?.some((feed) => feed.level === "warn");
  add(
    "Market data",
    feedError || quality?.verified === false
      ? "issue"
      : !freshness?.feeds?.length || quality?.verified == null
        ? "unknown"
        : feedWarning
          ? "review"
          : "clear",
    quality?.verified === false
      ? "Data integrity check failed."
      : feedError
        ? "Market data feed error."
        : feedWarning
          ? "A feed is degraded."
          : !freshness?.feeds?.length || quality?.verified == null
            ? "Freshness or integrity is not verified."
            : "Feed status and recorded data integrity checked.",
    "/system",
  );

  const connections = Object.values(connection?.connected ?? {});
  const disconnected = connections.some((value) => !value);
  add(
    "Execution engine",
    node.value === "offline" || disconnected
      ? "issue"
      : !node.up || !connections.length
        ? "unknown"
        : "clear",
    disconnected
      ? "Broker stream disconnected."
      : !connections.length
        ? "Broker connection status unavailable."
        : node.detail,
    "/system",
  );

  const technical = models?.some((model) => model.failure_type === "technical");
  const statistical = models?.some((model) => model.failure_type === "statistical");
  const activeHold = drift?.streams?.some((stream) => Boolean(stream.until));
  add(
    "Models & drift",
    technical
      ? "issue"
      : !models?.length || !drift?.streams
        ? "unknown"
        : statistical || activeHold
          ? "review"
          : "clear",
    technical
      ? "Technical model failure reported."
      : activeHold
        ? "A drift safety hold is reported."
        : statistical
          ? "Statistical degradation reported."
          : !models?.length || !drift?.streams
            ? "Model or drift evidence unavailable."
            : "No reported model or drift issue.",
    "/signals",
  );

  const errors = status?.checks?.some((check) => check.level === "error");
  const warnings = status?.checks?.some((check) => check.level === "warn");
  add(
    "Backend checks",
    errors ? "issue" : !status?.checks?.length ? "unknown" : warnings ? "review" : "clear",
    !status?.checks?.length
      ? "Backend status unavailable."
      : `${status.checks.length} checks reported.`,
    "/system",
  );

  const state = summarizeReadiness(checks);
  return (
    <SectionCard
      id="readiness-summary"
      title="Operational readiness"
      badge={<Badge state={state} />}
      actions={!detailed ? <Link to="/system">Diagnostics</Link> : undefined}
    >
      <div className="readiness-checks">
        {checks.map((check) => (
          <Link key={check.label} to={check.to} className="readiness-check">
            <span className="grow">
              <strong>{check.label}</strong>
              {detailed ? (
                <span className="caption muted readiness-detail">{check.detail}</span>
              ) : null}
            </span>
            <Badge state={check.state} />
          </Link>
        ))}
      </div>
      {checks.some((check) => check.state === "unknown") ? (
        <p className="muted caption m-0">
          Some evidence is unavailable. This summary cannot verify readiness.
        </p>
      ) : null}
    </SectionCard>
  );
}
