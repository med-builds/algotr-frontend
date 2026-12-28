import { useAccountQuery, useAutomationQuery, useReadinessQuery } from "../../api/queries";
import { time } from "../../format";
import { AutomationEditor } from "./editors";
import { automationSummary, observed, protectionSummary } from "./model";
import { LinkAction, Page, Panel, Pill, Unavailable, Updated } from "./shared";

export default function Autopilot() {
  const account = observed(useAccountQuery());
  const query = useAutomationQuery();
  const automation = observed(query);
  const readiness = observed(useReadinessQuery());
  const safety = protectionSummary(readiness);
  return (
    <Page
      title="Autopilot"
      description="Choose whether ALGOTr observes, previews or trades in your simulated account."
    >
      <Panel title="Current status" action={<LinkAction to="/risk">Protection</LinkAction>}>
        <h3 className="consumer-status">{automationSummary(automation, account)}</h3>
        {automation ? (
          <>
            <p>
              {automation.next_run
                ? `Next scheduled run: ${time(automation.next_run)}`
                : "No scheduled run reported."}
            </p>
            {automation.halted && <p>{automation.halted}</p>}
            <Pill tone={safety.tone}>{safety.title}</Pill>
            <p>{safety.description}</p>
            <Updated at={query.dataUpdatedAt} />
          </>
        ) : (
          <Unavailable name="automation status" query={query} />
        )}
        <LinkAction to="/command-center">See what Autopilot has done</LinkAction>
      </Panel>
      <AutomationEditor />
      <Panel title="How decisions are made">
        <p>
          ALGOTr evaluates approved strategies and available evidence. It may choose not to trade
          when data, Shariah screening or safety checks are insufficient. Practice results are not
          predictions of real-money returns.
        </p>
        <LinkAction to="/research">Research and models in Advanced</LinkAction>
      </Panel>
    </Page>
  );
}
