import { Icon } from "@blueprintjs/core";
import { Link } from "react-router";
import {
  useAccountQuery,
  useAutomationQuery,
  useDecisionsQuery,
  useReadinessQuery,
} from "../../api/queries";
import { ActionInbox } from "../../components/desk/ActionInbox";
import { Readiness } from "../../components/desk/Readiness";
import { signedPercent, tone } from "../../format";
import { useDetailLevel } from "../../shell/detailLevel";
import { readPref } from "../../shell/prefs";
import { automationSummary, currency, nextHomeAction, observed } from "./model";
import { DecisionRow, LinkAction, Page, Panel, Unavailable, Updated } from "./shared";

const STRATEGY_WORKFLOW = [
  {
    title: "Set the universe and constraints",
    description:
      "Review eligible instruments and Shariah screening evidence before research or testing.",
    to: "/compliance",
    action: "Review screening",
  },
  {
    title: "Explore research",
    description: "Compare strategy ideas and inspect the market evidence behind each candidate.",
    to: "/research",
    action: "Open research",
  },
  {
    title: "Test assumptions",
    description: "Run a historical backtest and inspect its validation and bias checks.",
    to: "/backtesting?family=halal-etf-trend&preset=standard",
    action: "Open backtests",
  },
  {
    title: "Compare models and forward evidence",
    description: "Review model health, shadow evaluation, drift and any active model holds.",
    to: "/signals",
    action: "Review model evidence",
  },
  {
    title: "Review lifecycle and promotion gates",
    description: "Inspect candidate status, forward evidence and every independent promotion gate.",
    to: "/strategies",
    action: "Review strategies",
  },
  {
    title: "Monitor approved practice trading",
    description:
      "Review paper mode and safeguards. Promotion does not bypass readiness or per-order approval.",
    to: "/automation",
    action: "Review Autopilot",
  },
];

export default function Home() {
  const [detailLevel] = useDetailLevel();
  const detailed = detailLevel === "detailed";
  const accountQuery = useAccountQuery();
  const automationQuery = useAutomationQuery();
  const readinessQuery = useReadinessQuery();
  const decisionsQuery = useDecisionsQuery(20);
  const account = observed(accountQuery);
  const automation = observed(automationQuery);
  const readiness = observed(readinessQuery);
  const decisions = observed(decisionsQuery);
  const next =
    !accountQuery.isPending && !automationQuery.isPending
      ? nextHomeAction(account, automation, readiness, readPref("setup-reviewed", false))
      : undefined;

  return (
    <Page title="Home">
      <ActionInbox
        dayPl={account?.day_pl}
        lastEquity={account?.last_equity ?? account?.equity}
        audience="standard"
      />
      {next && (
        <section
          className={`consumer-setup-banner next-action ${next.kind}`}
          aria-label="Next step"
        >
          <Icon
            icon={
              next.kind === "review"
                ? "shield"
                : next.kind === "setup"
                  ? "tick-circle"
                  : "automatic-updates"
            }
            size={24}
            aria-hidden="true"
          />
          <div>
            <h2>{next.title}</h2>
            <p>{next.description}</p>
          </div>
          <Link className="consumer-primary" to={next.to}>
            {next.label}
          </Link>
        </section>
      )}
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
      <div className="consumer-grid status-grid">
        <Panel title="Autopilot" action={<LinkAction to="/automation">Manage</LinkAction>}>
          <div className="consumer-status-line">
            <Icon icon="automatic-updates" size={22} aria-hidden="true" />
            <strong>{automationSummary(automation, account)}</strong>
          </div>
          {automation ? (
            <p>
              {automation.halted
                ? "A safety stop is active."
                : automation.config.mode === "dry-run"
                  ? "No broker orders are sent by preview mode."
                  : automation.config.mode === "off"
                    ? "No new scheduled automation runs."
                    : "Individual order approval is required."}
            </p>
          ) : (
            <Unavailable name="automation status" query={automationQuery} />
          )}
        </Panel>
        <Readiness detailed={detailed} />
      </div>
      <Panel title="Strategy workflow">
        <p>
          Carry a candidate through screening, research, backtesting, forward evaluation and
          promotion review. Each stage has its own evidence; a passing result at one stage does not
          clear a failed gate at another.
        </p>
        <ol className="consumer-workflow">
          {STRATEGY_WORKFLOW.map((step) => (
            <li className="consumer-workflow-step" key={step.to}>
              <div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
              <LinkAction to={step.to}>{step.action}</LinkAction>
            </li>
          ))}
        </ol>
      </Panel>
      {detailed && (
        <Panel title="Quantitative and system detail">
          <dl className="consumer-diagnostic-grid">
            <div>
              <dt>Automation mode</dt>
              <dd>{automation?.config.mode ?? "Unavailable"}</dd>
            </div>
            <div>
              <dt>Execution state</dt>
              <dd>{automation?.kill_state ?? "Unavailable"}</dd>
            </div>
            <div>
              <dt>Strategy engine</dt>
              <dd>{automation?.config.engine ?? "Unavailable"}</dd>
            </div>
            <div>
              <dt>Configured strategies</dt>
              <dd>{automation?.config.strategies.join(", ") || "None reported"}</dd>
            </div>
            <div>
              <dt>Readiness result</dt>
              <dd>{readiness?.state ?? "Unavailable"}</dd>
            </div>
            <div>
              <dt>Readiness checked</dt>
              <dd>
                {readiness?.checked_at
                  ? new Date(readiness.checked_at).toLocaleString()
                  : "Unavailable"}
              </dd>
            </div>
            <div>
              <dt>Configuration revision</dt>
              <dd>{automation?.config_revision ?? "Unavailable"}</dd>
            </div>
            <div>
              <dt>Individual order gate</dt>
              <dd>
                {readiness?.authorization_verified === false
                  ? "Per-order approval remains unverified"
                  : "Unavailable"}
              </dd>
            </div>
          </dl>
        </Panel>
      )}
      <Panel
        title="Recent decisions"
        action={<LinkAction to="/command-center">View activity</LinkAction>}
      >
        {!decisions ? (
          <Unavailable name="decision history" query={decisionsQuery} />
        ) : decisions.length ? (
          decisions
            .slice(0, 3)
            .map((decision) => <DecisionRow key={decision.id} decision={decision} compact />)
        ) : (
          <p className="consumer-empty">No recorded decisions yet.</p>
        )}
      </Panel>
    </Page>
  );
}
