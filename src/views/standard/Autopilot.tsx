import { useAccountQuery, useAutomationQuery, useReadinessQuery } from "../../api/queries";
import { time } from "../../format";
import { AutomationEditor } from "./editors";
import { splitProtectionIssues } from "./insights";
import { automationSummary, observed, protectionSummary } from "./model";
import { LinkAction, Page, Panel, Pill, Unavailable } from "./shared";

export default function Autopilot() {
  const accountQuery = useAccountQuery();
  const automationQuery = useAutomationQuery();
  const readinessQuery = useReadinessQuery();
  const account = observed(accountQuery);
  const automation = observed(automationQuery);
  const readiness = observed(readinessQuery);
  const protection = protectionSummary(readiness);
  const split = readiness ? splitProtectionIssues(readiness) : null;
  const reportedBlockers = split
    ? split.reportedGroups.reduce((sum, group) => sum + group.issues.length, 0)
    : 0;
  const strategies = automation?.config.strategies ?? [];
  const paused = new Set(automation?.config.paused ?? []);
  const latestRun = automation?.runs?.[0];

  return (
    <Page
      title="Autopilot"
      description="Control how ALGOTr evaluates opportunities and sends practice orders."
    >
      <Panel
        title="Current status"
        action={<LinkAction to="/strategies">Browse strategies</LinkAction>}
      >
        {!automation ? (
          <Unavailable name="autopilot status" query={automationQuery} />
        ) : (
          <>
            <div className="consumer-status-line">
              <Pill tone={protection.tone}>{protection.title}</Pill>
              <strong>{automationSummary(automation, account)}</strong>
              {reportedBlockers > 0 && (
                <span className="consumer-note">
                  {reportedBlockers} reported safety{" "}
                  {reportedBlockers === 1 ? "blocker" : "blockers"}
                </span>
              )}
            </div>
            <div className="consumer-kpi-row">
              <div className="consumer-kpi">
                <span>Active strategies</span>
                <strong>{strategies.length}</strong>
              </div>
              <div className="consumer-kpi">
                <span>Next scheduled run</span>
                <strong>{automation.next_run ? time(automation.next_run) : "Not scheduled"}</strong>
              </div>
              <div className="consumer-kpi">
                <span>Last recorded run</span>
                <strong>{latestRun?.time ? time(latestRun.time) : "None yet"}</strong>
              </div>
            </div>
            {strategies.length > 0 && (
              <section className="consumer-badge-row" aria-label="Configured strategies">
                {strategies.map((name) => (
                  <span key={name} className="consumer-meta-tag">
                    {name}
                    {paused.has(name) ? " · paused" : ""}
                  </span>
                ))}
              </section>
            )}
          </>
        )}
      </Panel>
      <AutomationEditor />
      <Panel title="Learn and review">
        <LinkAction to="/command-center">See decisions and orders</LinkAction>
        <LinkAction to="/risk">Review safety checks</LinkAction>
        <details className="consumer-details">
          <summary>How decisions are made</summary>
          <p>
            ALGOTr evaluates approved strategies and available evidence. It may choose not to trade
            when data, Shariah screening or safety checks are insufficient. Practice results are not
            predictions of real-money returns.
          </p>
          <LinkAction to="/research">Research and models in Technical</LinkAction>
        </details>
      </Panel>
    </Page>
  );
}
