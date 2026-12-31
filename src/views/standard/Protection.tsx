import { useState } from "react";
import {
  useComplianceHoldingsQuery,
  useLedgerReconciliationQuery,
  useReadinessQuery,
} from "../../api/queries";
import { time } from "../../format";
import { useDetailLevel } from "../../shell/detailLevel";
import { RiskEditor } from "./editors";
import { splitProtectionIssues } from "./insights";
import { checkLabels, observed, protectionSummary, stateLabels } from "./model";
import { LinkAction, Page, Panel, Pill, SymbolButton, Unavailable } from "./shared";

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
  const split = readiness ? splitProtectionIssues(readiness) : undefined;
  const reportedCount =
    split?.reportedGroups.reduce((total, group) => total + group.issues.length, 0) ?? 0;
  const unreportedCount = split?.unreportedChecks.length ?? 0;

  return (
    <Panel title="Safety checks">
      {query.isPending ? (
        <Unavailable name="safety checks" query={query} />
      ) : (
        <>
          <div className="consumer-status-line">
            <Pill tone={summary.tone}>{summary.title}</Pill>
            {readiness && (reportedCount > 0 || unreportedCount > 0) && (
              <span className="consumer-note">
                {reportedCount > 0 && unreportedCount > 0
                  ? `${reportedCount} reported ${reportedCount === 1 ? "issue" : "issues"} · ${unreportedCount} not reported`
                  : reportedCount > 0
                    ? `${reportedCount} reported ${reportedCount === 1 ? "issue" : "issues"}`
                    : `${unreportedCount} ${unreportedCount === 1 ? "check" : "checks"} not reported yet`}
              </span>
            )}
          </div>
          <p>{summary.description}</p>
          {!readiness ? (
            <Unavailable name="safety checks" query={query} />
          ) : (
            <>
              {split && split.reportedGroups.length > 0 && (
                <div className="consumer-issue-groups">
                  {split.reportedGroups.map((group) => (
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
                          {group.issues.length} {group.issues.length === 1 ? "blocker" : "blockers"}
                        </Pill>
                      </div>
                      <p>{group.help}</p>
                      {group.issues.map((check) => (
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
                      ))}
                      {!compact && <LinkAction to={group.to}>{group.action}</LinkAction>}
                    </section>
                  ))}
                </div>
              )}
              {split && split.unreportedChecks.length > 0 && (
                <details className="consumer-details" open={detailed || undefined}>
                  <summary>
                    Not yet reported ({split.unreportedChecks.length}{" "}
                    {split.unreportedChecks.length === 1 ? "check" : "checks"})
                  </summary>
                  <p className="consumer-note">
                    These required checks were not included in the latest backend response and must
                    report clear before practice trading can run.
                  </p>
                  <ul className="consumer-unreported-list">
                    {split.unreportedChecks.map((check) => (
                      <li key={check.name}>{checkLabels[check.name] ?? check.name}</li>
                    ))}
                  </ul>
                </details>
              )}
              <details className="consumer-details" open={detailed || undefined}>
                <summary>All reported checks ({readiness.checks.length})</summary>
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
                      {check.required_for_practice === false && (
                        <p className="consumer-note">
                          Research or inactive source; not a practice blocker.
                        </p>
                      )}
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
                <SymbolButton symbol={holding.symbol} />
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
      description="Live guardrail utilization, active safety blockers, and account screening records."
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
