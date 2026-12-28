import {
  useComplianceHoldingsQuery,
  useLedgerReconciliationQuery,
  useReadinessQuery,
} from "../../api/queries";
import { time } from "../../format";
import { RiskEditor } from "./editors";
import { checkLabels, observed, protectionSummary, stateLabels } from "./model";
import { LinkAction, Page, Panel, Pill, Unavailable } from "./shared";

export function SafetyChecks() {
  const query = useReadinessQuery();
  const readiness = observed(query);
  const summary = protectionSummary(readiness);
  return (
    <Panel title="Safety checks">
      <Pill tone={summary.tone}>{summary.title}</Pill>
      <p>{summary.description}</p>
      {!readiness ? (
        <Unavailable name="safety checks" query={query} />
      ) : (
        <>
          <p className="consumer-note">
            Checked {time(readiness.checked_at)}. Individual authorization is not verified by this
            summary.
          </p>
          {readiness.checks.length ? (
            readiness.checks.map((check) => (
              <details className="consumer-details consumer-check" key={check.name}>
                <summary>
                  <span>{checkLabels[check.name] ?? check.name}</span>
                  <Pill
                    tone={
                      check.state === "clear"
                        ? "success"
                        : check.state === "blocked"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {stateLabels[check.state]}
                  </Pill>
                </summary>
                <p>{check.detail}</p>
              </details>
            ))
          ) : (
            <p>No individual check evidence returned.</p>
          )}
          {readiness.reasons.length > 0 && (
            <details className="consumer-details">
              <summary>Recorded reasons</summary>
              <ul>
                {[...new Set(readiness.reasons)].map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </Panel>
  );
}

export default function Protection() {
  const holdingsQuery = useComplianceHoldingsQuery();
  const ledgerQuery = useLedgerReconciliationQuery();
  const holdings = observed(holdingsQuery);
  const ledger = observed(ledgerQuery);
  return (
    <Page
      title="Protection"
      description="Understand what can stop trading and review the limits you have set."
    >
      <SafetyChecks />
      <RiskEditor />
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
    </Page>
  );
}
