import { Icon } from "@blueprintjs/core";
import { Link } from "react-router";
import {
  useAccountQuery,
  useAutomationQuery,
  useDecisionsQuery,
  usePositionsQuery,
  useReadinessQuery,
} from "../../api/queries";
import { percent, quantity, signedPercent, time, tone } from "../../format";
import { readPref } from "../../shell/prefs";
import { useSymbolDrawer } from "../../shell/symbolDrawer";
import { decisionHighlights, portfolioAllocation, sortPositions } from "./insights";
import {
  automationSummary,
  currency,
  nextHomeAction,
  observed,
  protectionIssues,
  protectionSummary,
} from "./model";
import {
  AllocationStrip,
  DecisionRow,
  LinkAction,
  Page,
  Panel,
  Pill,
  Unavailable,
  Updated,
} from "./shared";

export default function Home() {
  const accountQuery = useAccountQuery();
  const positionsQuery = usePositionsQuery();
  const automationQuery = useAutomationQuery();
  const readinessQuery = useReadinessQuery();
  const decisionsQuery = useDecisionsQuery(20);
  const account = observed(accountQuery);
  const positions = observed(positionsQuery);
  const automation = observed(automationQuery);
  const readiness = observed(readinessQuery);
  const decisions = observed(decisionsQuery);
  const protection = protectionSummary(readiness);
  const issues = readiness ? protectionIssues(readiness) : [];
  const reportedIssues = issues.filter((check) => check.reported).length;
  const unreportedIssues = issues.length - reportedIssues;
  const next =
    !accountQuery.isPending && !automationQuery.isPending
      ? nextHomeAction(account, automation, readiness, readPref("setup-reviewed", false))
      : undefined;

  const openSymbol = useSymbolDrawer();
  const sortedPositions = positions ? sortPositions(positions, "largest") : undefined;
  const allocation = portfolioAllocation(account, positions);
  const topHoldings = sortedPositions?.slice(0, 5);
  const investedValue = allocation?.invested;

  const protectionNote = !readiness
    ? protection.description
    : reportedIssues > 0 && unreportedIssues > 0
      ? `${reportedIssues} reported issue${reportedIssues === 1 ? "" : "s"} · ${unreportedIssues} unverified`
      : reportedIssues > 0
        ? `${reportedIssues} check${reportedIssues === 1 ? "" : "s"} need attention.`
        : unreportedIssues > 0
          ? `${unreportedIssues} check${unreportedIssues === 1 ? "" : "s"} not included in latest report.`
          : protection.description;

  return (
    <Page title="Overview">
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
            size={18}
            aria-hidden="true"
          />
          <div className="consumer-banner-copy">
            <strong>{next.title}</strong>
            <span>{next.description}</span>
          </div>
          <Link className="consumer-primary" to={next.to}>
            {next.label}
          </Link>
        </section>
      )}

      <Panel
        title="Portfolio"
        action={<LinkAction to="/positions">Full portfolio</LinkAction>}
        className="consumer-hero"
      >
        {account ? (
          <>
            <div className="consumer-hero-head">
              <div className="consumer-balance">{currency(account.equity, account.currency)}</div>
              <Pill
                tone={account.day_pl > 0 ? "success" : account.day_pl < 0 ? "danger" : "neutral"}
              >
                {account.day_pl > 0 ? "+" : ""}
                {currency(account.day_pl, account.currency)} (
                {signedPercent(account.day_pl_pct / 100)}) today
              </Pill>
            </div>
            <div className="consumer-kpi-row">
              <div className="consumer-kpi">
                <span>Available cash</span>
                <strong>{currency(account.cash, account.currency)}</strong>
              </div>
              <div className="consumer-kpi">
                <span>Invested</span>
                <strong>
                  {investedValue != null ? currency(investedValue, account.currency) : "—"}
                </strong>
              </div>
              <div className="consumer-kpi">
                <span>Holdings</span>
                <strong>{sortedPositions ? sortedPositions.length : "—"}</strong>
              </div>
            </div>
            <AllocationStrip allocation={allocation} />
            <Updated at={accountQuery.dataUpdatedAt} />
          </>
        ) : (
          <Unavailable name="account balance" query={accountQuery} />
        )}
      </Panel>

      <div className="consumer-grid status-grid">
        <Panel title="Autopilot" action={<LinkAction to="/automation">Manage</LinkAction>}>
          <div className="consumer-status-line">
            <Icon icon="automatic-updates" size={18} aria-hidden="true" />
            <strong>{automationSummary(automation, account)}</strong>
          </div>
          {automation ? (
            <p className="consumer-meta">
              {automation.halted
                ? "Safety stop active — no orders will run."
                : automation.config.mode === "dry-run"
                  ? "Preview only — evaluates signals without sending broker orders."
                  : automation.config.mode === "off"
                    ? "Manual mode — no scheduled automation runs."
                    : automation.next_run
                      ? `Next run ${time(automation.next_run)} · ${automation.config.strategies.length || 0} active ${automation.config.strategies.length === 1 ? "strategy" : "strategies"}.`
                      : "Individual order approval is enforced."}
            </p>
          ) : (
            <Unavailable name="automation status" query={automationQuery} />
          )}
        </Panel>
        <Panel title="Protection" action={<LinkAction to="/risk">Review checks</LinkAction>}>
          <div className="consumer-status-line">
            <Pill tone={protection.tone}>{protection.title}</Pill>
          </div>
          <p className="consumer-meta">{protectionNote}</p>
        </Panel>
      </div>

      <div className="consumer-grid">
        <Panel title="Top holdings" action={<LinkAction to="/markets">Browse markets</LinkAction>}>
          {!topHoldings ? (
            <Unavailable name="holdings" query={positionsQuery} />
          ) : topHoldings.length ? (
            topHoldings.map((position) => {
              const weight = allocation?.weightsBySymbol[position.symbol];
              return (
                <button
                  type="button"
                  className="consumer-item consumer-item-top consumer-row-btn"
                  key={position.symbol}
                  aria-label={`Inspect ${position.symbol}`}
                  onClick={() => openSymbol(position.symbol)}
                >
                  <div>
                    <strong>{position.symbol}</strong>
                    <p>
                      {quantity(position.qty)}{" "}
                      {position.asset_class?.includes("crypto") ? "units" : "shares"}
                      {weight != null && weight > 0 ? ` · ${percent(weight, 1)}` : ""}
                    </p>
                  </div>
                  <div className="consumer-right">
                    <strong>{currency(position.market_value, account?.currency)}</strong>
                    <p className={tone(position.unrealized_pl)}>
                      {position.unrealized_pl > 0 ? "+" : ""}
                      {currency(position.unrealized_pl, account?.currency)}
                      {position.unrealized_plpc != null
                        ? ` (${signedPercent(position.unrealized_plpc)})`
                        : ""}
                    </p>
                  </div>
                </button>
              );
            })
          ) : (
            <p className="consumer-empty">No open holdings reported yet.</p>
          )}
        </Panel>

        <Panel
          title="Recent decisions"
          action={<LinkAction to="/command-center">View activity</LinkAction>}
        >
          {!decisions ? (
            <Unavailable name="decision history" query={decisionsQuery} />
          ) : decisions.length ? (
            decisions.slice(0, 4).map((decision) => {
              const info = decisionHighlights(decision);
              return (
                <DecisionRow
                  key={decision.id}
                  decision={decision}
                  compact
                  badges={
                    <>
                      <Pill tone={info.riskTone}>{info.riskLabel}</Pill>
                      <span className="consumer-meta-tag">{info.strategy}</span>
                    </>
                  }
                >
                  {info.primaryReason && <p className="consumer-clamp-1">{info.primaryReason}</p>}
                </DecisionRow>
              );
            })
          ) : (
            <p className="consumer-empty">No recorded decisions yet.</p>
          )}
        </Panel>
      </div>
    </Page>
  );
}
