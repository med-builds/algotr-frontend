import { Icon } from "@blueprintjs/core";
import { Link } from "react-router";
import {
  useAccountQuery,
  useAutomationQuery,
  useDecisionsQuery,
  useReadinessQuery,
} from "../../api/queries";
import { signedPercent, tone } from "../../format";
import { accountEnvironment } from "../../shell/env";
import { readPref } from "../../shell/prefs";
import { automationSummary, currency, observed, protectionSummary } from "./model";
import { DecisionRow, LinkAction, Page, Panel, Pill, Unavailable, Updated } from "./shared";

export default function Home() {
  const accountQuery = useAccountQuery();
  const automationQuery = useAutomationQuery();
  const readinessQuery = useReadinessQuery();
  const decisionsQuery = useDecisionsQuery(20);
  const account = observed(accountQuery);
  const automation = observed(automationQuery);
  const readiness = observed(readinessQuery);
  const decisions = observed(decisionsQuery);
  const protection = protectionSummary(readiness);
  const verified = accountEnvironment(account) === "paper";

  return (
    <Page
      title="Home"
      description="Your money, your autopilot and the checks protecting your account."
    >
      {(!readPref("setup-reviewed", false) || !verified) && (
        <section className="consumer-setup-banner">
          <Icon icon="help" size={24} />
          <div>
            <h2>{verified ? "Get started with ALGOTr" : "Verify your practice account"}</h2>
            <p>
              {verified
                ? "Review how automation works and choose your preferences."
                : "Check the account connection before changing automation."}
            </p>
          </div>
          <Link className="consumer-primary" to="/setup">
            {verified ? "Review setup" : "Review account"}
          </Link>
        </section>
      )}
      <div className="consumer-grid hero-grid">
        <Panel
          title="Portfolio value"
          action={<LinkAction to="/positions">View portfolio</LinkAction>}
          className="consumer-hero"
        >
          {account ? (
            <>
              <div className="consumer-balance">{currency(account.equity, account.currency)}</div>
              <p className={tone(account.day_pl)}>
                {currency(account.day_pl, account.currency)} ({signedPercent(account.day_pl_pct)})
                today
              </p>
              <div className="consumer-metric-inline">
                <span>Available cash</span>
                <strong>{currency(account.cash, account.currency)}</strong>
              </div>
              <Updated at={accountQuery.dataUpdatedAt} />
            </>
          ) : (
            <Unavailable name="account balance" query={accountQuery} />
          )}
        </Panel>
        <Panel title="Autopilot" action={<LinkAction to="/automation">Manage</LinkAction>}>
          <h3 className="consumer-status">{automationSummary(automation, account)}</h3>
          <p>
            {automation?.config.mode === "dry-run"
              ? "The system can prepare proposals without sending practice orders."
              : automation?.config.mode === "off"
                ? "Automatic trading is not configured to run."
                : "Safety checks and individual order approvals still apply."}
          </p>
          {!automation && <Unavailable name="automation status" query={automationQuery} />}
        </Panel>
      </div>
      <Panel title="Protection" action={<LinkAction to="/risk">Review checks</LinkAction>}>
        <div className="consumer-protection-summary">
          <Icon icon="shield" size={26} />
          <div>
            <Pill tone={protection.tone}>{protection.title}</Pill>
            <p>{protection.description}</p>
          </div>
        </div>
      </Panel>
      <Panel
        title="Recent decisions"
        action={<LinkAction to="/command-center">View activity</LinkAction>}
      >
        {!decisions ? (
          <Unavailable name="decision history" query={decisionsQuery} />
        ) : decisions.length ? (
          decisions
            .slice(0, 3)
            .map((decision) => <DecisionRow key={decision.id} decision={decision} />)
        ) : (
          <p className="consumer-empty">No recorded decisions yet.</p>
        )}
      </Panel>
    </Page>
  );
}
