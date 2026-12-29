import { useState } from "react";
import {
  useComplianceHoldingsQuery,
  useLedgerReconciliationQuery,
  useReadinessQuery,
} from "../../api/queries";
import { time } from "../../format";
import { useDetailLevel } from "../../shell/detailLevel";
import { RiskEditor } from "./editors";
import {
  checkLabels,
  groupedProtectionIssues,
  observed,
  protectionSummary,
  stateLabels,
} from "./model";
import { LinkAction, Page, Panel, Pill, Unavailable } from "./shared";

const stateTone = {
  clear: "success",
  blocked: "danger",
  degraded: "warning",
  unknown: "warning",
} as const;

export function SafetyChecks({ compact = false }: { compact?: boolean }) {
  const [level] = useDetailLevel();
  const detailed = level === "detailed";
  const query = useReadinessQuery();
  const readiness = observed(query);
  const summary = protectionSummary(readiness);
  const groups = readiness ? groupedProtectionIssues(readiness) : [];
  return (
    <Panel title="Safety checks">
      {query.isPending ? (
        <Unavailable name="safety checks" query={query} />
      ) : (
        <>
          <div className="consumer-status-line">
            <Pill tone={summary.tone}>{summary.title}</Pill>
            {summary.count != null && summary.count > 0 && (
              <span className="consumer-note">{summary.count} checks need attention</span>
            )}
          </div>
          <p>{summary.description}</p>
          {!readiness ? (
            <Unavailable name="safety checks" query={query} />
          ) : (
            <>
              {groups.length > 0 && (
                <div className="consumer-issue-groups">
                  {groups.map((group) => (
                    <section key={group.id} className="consumer-issue" aria-label={group.title}>
                      <div className="consumer-item-top">
                        <h3>{group.title}</h3>
                        <Pill
                          tone={
                            group.issues.some((check) => check.state === "blocked")
                              ? "danger"
                              : "warning"
                          }
                        >
                          {group.issues.length} {group.issues.length === 1 ? "issue" : "issues"}
                        </Pill>
                      </div>
                      <p>{group.help}</p>
                      <details className="consumer-details" open={detailed || undefined}>
                        <summary>
                          See {group.issues.length === 1 ? "the reason" : "reasons"}
                        </summary>
                        {group.issues.map((check) => (
                          <div
                            key={`${check.name}:${check.reported ? check.detail : "missing"}:${check.state}`}
                            className="consumer-issue-record"
                          >
                            <div className="consumer-item-top">
                              <strong>{checkLabels[check.name] ?? check.name}</strong>
                              <Pill tone={stateTone[check.state]}>
                                {check.reported ? stateLabels[check.state] : "No result"}
                              </Pill>
                            </div>
                            <p>{check.detail}</p>
                          </div>
                        ))}
                      </details>
                      {!compact && <LinkAction to={group.to}>{group.action}</LinkAction>}
                    </section>
                  ))}
                </div>
              )}
              <details className="consumer-details" open={detailed || undefined}>
                <summary>All reported checks</summary>
                {readiness.checks.length ? (
                  readiness.checks.map((check) => (
                    <div
                      key={`${check.name}:${check.detail}:${check.state}`}
                      className="consumer-issue-record"
                    >
                      <div className="consumer-item-top">
                        <strong>{checkLabels[check.name] ?? check.name}</strong>
                        <Pill tone={stateTone[check.state]}>{stateLabels[check.state]}</Pill>
                      </div>
                      <p>{check.detail}</p>
                    </div>
                  ))
                ) : (
                  <p>No individual check results were returned.</p>
                )}
                {readiness.reasons.length > 0 && (
                  <>
                    <h3>Recorded reasons</h3>
                    <ul>
                      {[...new Set(readiness.reasons)].map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </>
                )}
              </details>
              <p className="consumer-note">
                Checked {time(readiness.checked_at)}. Individual order approval is not verified by
                this summary.
              </p>
            </>
          )}
        </>
      )}
    </Panel>
  );
}

function AccountRecords() {
  const holdingsQuery = useComplianceHoldingsQuery();
  const ledgerQuery = useLedgerReconciliationQuery();
  const holdings = observed(holdingsQuery);
  const ledger = observed(ledgerQuery);
  return (
    <div className="consumer-grid">
      <Panel
        title="Shariah screening"
        action={<LinkAction to="/compliance">Full screening</LinkAction>}
      >
        {!holdings ? (
          <Unavailable name="holding screening" query={holdingsQuery} />
        ) : holdings.length ? (
          holdings.map((holding) => (
            <div key={holding.symbol} className="consumer-item">
              <div className="consumer-item-top">
                <strong>{holding.symbol}</strong>
                <Pill tone={holding.screening.allowed ? "success" : "danger"}>
                  {holding.screening.allowed ? "Reported eligible" : "Not eligible"}
                </Pill>
              </div>
              <p>{holding.screening.reason}</p>
            </div>
          ))
        ) : (
          <p>No holding screening records returned.</p>
        )}
      </Panel>
      <Panel
        title="Account records"
        action={<LinkAction to="/reconciliation">Compare records</LinkAction>}
      >
        {ledger === undefined ? (
          <Unavailable name="record comparison" query={ledgerQuery} />
        ) : ledger === null ? (
          <p>No comparison has been recorded.</p>
        ) : (
          <>
            <Pill tone={ledger.ok ? "neutral" : "danger"}>
              {ledger.ok ? "Matched at last check" : "Differences detected"}
            </Pill>
            <p>
              Checked {time(ledger.checked)} · {ledger.differences.length} recorded differences.
            </p>
          </>
        )}
      </Panel>
    </div>
  );
}

export default function Protection() {
  const [level] = useDetailLevel();
  const detailed = level === "detailed";
  const [recordsOpen, setRecordsOpen] = useState(false);
  return (
    <Page
      title="Protection"
      description="See what needs attention before practice trading and review your current limits."
    >
      <SafetyChecks />
      <RiskEditor compact />
      <Panel title="Account and screening records">
        <p>
          Review screening results for your holdings and comparisons between broker and internal
          account records.
        </p>
        {detailed && (
          <p className="consumer-note">
            Each screen below is based on the latest returned records and may be unavailable
            independently.
          </p>
        )}
        <details
          className="consumer-details"
          onToggle={(event) => setRecordsOpen(event.currentTarget.open)}
        >
          <summary>Show account and screening records</summary>
          {recordsOpen && <AccountRecords />}
        </details>
      </Panel>
    </Page>
  );
}
