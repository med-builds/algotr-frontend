import { Link, useLocation } from "react-router";
import { useReadinessQuery } from "../../api/queries";
import type { components } from "../../api/schema";
import { time } from "../../format";
import { isStandardPath } from "../../shell/experience";
import { Loadable } from "../Loadable";
import { SectionCard } from "../SectionCard";
import { StatusBadge } from "../StatusBadge";

type State = components["schemas"]["ReadinessCheck"]["state"];
type Check = components["schemas"]["ReadinessCheck"];

const checkDestinations: Record<string, { to: string; label: string }> = {
  "Automation mode": { to: "/automation", label: "Review Autopilot" },
  "Automation halt": { to: "/risk", label: "Review safety stop" },
  "Drawdown protection": { to: "/risk", label: "Review loss protection" },
  "Broker restriction": { to: "/setup", label: "Review account" },
  "Cash and long-only account": { to: "/setup", label: "Review account" },
  "Trading node": { to: "/system", label: "Review connection" },
  "Independent breakers": { to: "/risk", label: "Review safeguards" },
  "Model drift": { to: "/signals", label: "Review model monitoring" },
  "Model registry": { to: "/strategies", label: "Review model records" },
  "Strategy lifecycle": { to: "/strategies", label: "Review strategy evidence" },
  "Market data": { to: "/system", label: "Review market data" },
  "Shariah evidence": { to: "/compliance", label: "Review Shariah screening" },
  "Persistent operational evidence": { to: "/system", label: "Review stored evidence" },
  "AI ensemble gate": { to: "/signals", label: "Review model eligibility" },
  Reconciliation: { to: "/reconciliation", label: "Review reconciliation" },
  "Audit chain": { to: "/audit", label: "Review decision records" },
  "Order authorization": { to: "/orders", label: "Review order checks" },
};

function destinationFor(check: Check) {
  return checkDestinations[check.name] ?? { to: "/system", label: "Review system evidence" };
}

const labels: Record<State, string> = {
  clear: "No reported issue",
  blocked: "Blocked",
  degraded: "Degraded",
  unknown: "Not verified",
};

const overviewNames: Record<string, string> = {
  "Automation mode": "Automation mode",
  "Automation halt": "Emergency stop",
  "Drawdown protection": "Loss protection",
  "Broker restriction": "Broker restrictions",
  "Cash and long-only account": "Cash account and long-only",
  "Trading node": "Practice execution connection",
  "Independent breakers": "Independent safety stops",
  "Model drift": "Model monitoring",
  "Model registry": "Model records",
  "Strategy lifecycle": "Strategy approval",
  "Market data": "Market data",
  "Shariah evidence": "Shariah screening",
  "Persistent operational evidence": "Stored safety evidence",
  "AI ensemble gate": "AI model readiness",
  Reconciliation: "Account reconciliation",
  "Audit chain": "Decision record integrity",
  "Order authorization": "Individual order checks",
};

function Badge({ state }: { state: State }) {
  return (
    <StatusBadge
      kind="risk"
      value={
        state === "blocked"
          ? "critical"
          : state === "degraded"
            ? "warn"
            : state === "clear"
              ? "normal"
              : "unknown"
      }
      label={labels[state]}
      compact
    />
  );
}

function CheckRow({ check, detailed }: { check: Check; detailed: boolean }) {
  const location = useLocation();
  const name = detailed ? check.name : (overviewNames[check.name] ?? check.name);
  const destination = destinationFor(check);
  const review =
    check.state !== "clear" ? (
      <Link
        className="readiness-review-link"
        to={destination.to}
        aria-label={`${destination.label}: ${name}`}
        state={
          !isStandardPath(destination.to)
            ? { standardReturn: location.pathname + location.search + location.hash }
            : undefined
        }
      >
        {destination.label}
      </Link>
    ) : null;
  return detailed ? (
    <div className="readiness-check" key={check.name}>
      <span className="grow">
        <strong>{name}</strong>
        <span className="caption muted readiness-detail">{check.detail}</span>
        {review}
      </span>
      <Badge state={check.state} />
    </div>
  ) : (
    <details className="readiness-check readiness-issue" key={check.name}>
      <summary>
        <strong>{name}</strong>
        <Badge state={check.state} />
      </summary>
      <p className="caption muted readiness-detail">{check.detail}</p>
      {review}
    </details>
  );
}

function isExpectedMode(check: Check) {
  return (
    check.name === "Automation mode" &&
    check.state === "blocked" &&
    (check.detail === "dry-run" || check.detail === "off")
  );
}

function isPerOrderCheck(check: Check) {
  return check.name === "Order authorization";
}

function readinessMessage(state: State, issueCount: number, expectedMode?: Check) {
  const count = issueCount === 1 ? "1 check" : `${String(issueCount)} checks`;
  const needs = issueCount === 1 ? "needs" : "need";
  if (expectedMode && issueCount === 0) {
    return expectedMode.detail === "dry-run"
      ? {
          title: "Preview mode is active",
          detail: "Decisions can be evaluated here. Preview mode does not send broker orders.",
        }
      : {
          title: "Automation is off",
          detail: "No new scheduled runs are reported. You can still review the readiness checks.",
        };
  }
  if (state === "blocked") {
    return {
      title: "Practice trading is blocked",
      detail: issueCount
        ? `${count} ${needs} attention. Review the checks below for the reported reason.`
        : "The service reports a block, but did not return the checks explaining it.",
    };
  }
  if (state === "degraded") {
    return {
      title: "Readiness needs review",
      detail: issueCount
        ? `${count} ${needs} attention. Open a check to see its latest result.`
        : "The service reports degraded readiness without check-level detail.",
    };
  }
  return {
    title: "Readiness is not confirmed",
    detail: issueCount
      ? `${count} ${issueCount === 1 ? "is" : "are"} not confirmed clear. Review the available evidence below.`
      : "The latest service response did not confirm readiness.",
  };
}

export function Readiness({ detailed = false }: { detailed?: boolean }) {
  const query = useReadinessQuery();
  const evidence = query.isError ? undefined : query.data;
  const checks = evidence?.checks ?? [];
  const expectedMode = checks.find(isExpectedMode);
  const orderCheck = checks.find(isPerOrderCheck);
  const attention = checks.filter(
    (check) => check.state !== "clear" && !isExpectedMode(check) && !isPerOrderCheck(check),
  );
  const message = evidence
    ? readinessMessage(evidence.state, attention.length, expectedMode)
    : undefined;
  // Keep every unresolved check in the default attention list. Each one has a
  // route to the workflow that owns its evidence, so users do not have to hunt.
  const shown = detailed ? checks : attention;
  return (
    <SectionCard
      id="readiness-summary"
      title="Operational readiness"
      badge={<Badge state={evidence?.state ?? "unknown"} />}
      actions={!detailed ? <Link to="/system">Diagnostics</Link> : undefined}
    >
      <Loadable
        query={query}
        isUnavailable={!evidence || !Array.isArray(evidence.checks)}
        unavailable="Readiness evidence unavailable."
      >
        {evidence && Array.isArray(evidence.checks) ? (
          <div className={detailed ? "readiness-content detailed" : "readiness-content"}>
            {message && (
              <div
                className={
                  expectedMode && attention.length === 0
                    ? "readiness-summary informational"
                    : "readiness-summary"
                }
              >
                <strong>{message.title}</strong>
                <p>{message.detail}</p>
              </div>
            )}

            {!detailed && expectedMode && (
              <p className="readiness-context">
                Current automation mode:{" "}
                <strong>{expectedMode.detail === "dry-run" ? "Preview only" : "Off"}</strong>
              </p>
            )}

            {attention.length > 0 ? (
              <section aria-label="Checks requiring attention" className="readiness-issues">
                <div className="readiness-list-heading">
                  <h3>Checks to review</h3>
                  <span>
                    {attention.length === 1
                      ? "1 check needs review"
                      : `${attention.length} checks need review`}
                  </span>
                </div>
                <div className={`readiness-checks ${detailed ? "detailed" : "overview"}`}>
                  {shown.map((check) => (
                    <CheckRow key={check.name} check={check} detailed={detailed} />
                  ))}
                </div>
                {!detailed && checks.length > shown.length && (
                  <details className="readiness-all-checks">
                    <summary>View all {checks.length} checks, including passing checks</summary>
                    <div className="readiness-checks detailed">
                      {checks.map((check) => (
                        <CheckRow key={check.name} check={check} detailed />
                      ))}
                    </div>
                  </details>
                )}
              </section>
            ) : (
              <>
                <p className="readiness-clear">No reported issues in the returned checks.</p>
                {checks.length > 0 && (
                  <details className="readiness-all-checks">
                    <summary>Review all {checks.length} checks and their evidence</summary>
                    <div className="readiness-checks detailed">
                      {checks.map((check) => (
                        <CheckRow key={check.name} check={check} detailed />
                      ))}
                    </div>
                  </details>
                )}
              </>
            )}

            {!detailed && orderCheck && (
              <p className="readiness-context">
                <strong>Individual order approval:</strong> checked separately for each order; it is
                not a readiness-wide approval.
              </p>
            )}

            {evidence.reasons.length > 0 && (
              <details className="readiness-reasons">
                <summary>Service summary</summary>
                <ul>
                  {evidence.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </details>
            )}
            <p className="caption muted m-0">
              Checked {time(evidence.checked_at)}. Individual order authorization is assessed
              separately for each order.
            </p>
          </div>
        ) : null}
      </Loadable>
    </SectionCard>
  );
}
