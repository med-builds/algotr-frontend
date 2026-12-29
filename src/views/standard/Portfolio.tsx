import { lazy, Suspense, useEffect, useState } from "react";
import { api } from "../../api/client";
import { useAccountQuery, usePositionsQuery } from "../../api/queries";
import { day, percent, quantity, time, tone } from "../../format";
import { useDetailLevel } from "../../shell/detailLevel";
import { currency, observed } from "./model";
import { LinkAction, Page, Panel, Unavailable, Updated } from "./shared";

const HistoryChart = lazy(() => import("./HistoryChart"));

const periods = [
  ["1D", "Day"],
  ["1W", "Week"],
  ["1M", "Month"],
  ["3M", "3 months"],
  ["1A", "Year"],
] as const;

export default function Portfolio() {
  const [detailLevel] = useDetailLevel();
  const detailed = detailLevel === "detailed";
  const accountQuery = useAccountQuery();
  const positionsQuery = usePositionsQuery();
  const account = observed(accountQuery);
  const positions = observed(positionsQuery);
  const [historyOpen, setHistoryOpen] = useState(detailed);
  useEffect(() => {
    if (detailed) setHistoryOpen(true);
  }, [detailed]);
  return (
    <Page
      title="Portfolio"
      description="See what you own, what is available in cash and how your account value has changed."
    >
      <Panel title="Account value" className="consumer-hero">
        {account ? (
          <>
            <div className="consumer-balance">{currency(account.equity, account.currency)}</div>
            <div className="consumer-grid">
              <div className="consumer-metric">
                <span>Available cash</span>
                <strong>{currency(account.cash, account.currency)}</strong>
              </div>
              <div className="consumer-metric">
                <span>Change today</span>
                <strong className={tone(account.day_pl)}>
                  {currency(account.day_pl, account.currency)}
                </strong>
              </div>
            </div>
            <Updated at={accountQuery.dataUpdatedAt} />
          </>
        ) : (
          <Unavailable name="account balance" query={accountQuery} />
        )}
      </Panel>
      <Panel
        title="Your holdings"
        action={<LinkAction to="/command-center?view=orders">Review orders</LinkAction>}
      >
        <div className="consumer-grid portfolio-summary">
          <div className="consumer-metric">
            <span>Reported invested value</span>
            <strong>
              {positions
                ? currency(
                    positions.reduce((total, item) => total + item.market_value, 0),
                    account?.currency,
                  )
                : "Unavailable"}
            </strong>
            <small>Sum of broker-reported position values</small>
          </div>
          <div className="consumer-metric">
            <span>Reported holdings</span>
            <strong>
              {positions ? new Intl.NumberFormat().format(positions.length) : "Unavailable"}
            </strong>
            <small>Positions returned by the broker</small>
          </div>
        </div>
        {!positions ? (
          <Unavailable name="holdings" query={positionsQuery} />
        ) : positions.length ? (
          positions.map((position) => (
            <div className="consumer-item consumer-item-top" key={position.symbol}>
              <div>
                <strong>{position.symbol}</strong>
                <p>
                  {quantity(position.qty)}{" "}
                  {position.asset_class?.includes("crypto") ? "units" : "shares"}
                </p>
              </div>
              <div className="consumer-right">
                <strong>{currency(position.market_value, account?.currency)}</strong>
                <p className={tone(position.unrealized_pl)}>
                  {currency(position.unrealized_pl, account?.currency)} unrealized
                </p>
                {detailed && (
                  <p className="consumer-position-detail">
                    Avg entry {currency(position.avg_entry_price, account?.currency)} · Last{" "}
                    {currency(position.current_price, account?.currency)}
                    {position.unrealized_plpc != null
                      ? ` · ${percent(position.unrealized_plpc, 2)} unrealized`
                      : ""}
                    {position.qty_available != null
                      ? ` · ${quantity(position.qty_available)} available`
                      : ""}
                  </p>
                )}
              </div>
            </div>
          ))
        ) : (
          <p className="consumer-empty">No holdings reported by the broker.</p>
        )}
      </Panel>
      <Panel title="Account history">
        <details
          className="consumer-details"
          open={historyOpen}
          onToggle={(event) => setHistoryOpen(event.currentTarget.open)}
        >
          <summary>Show account value over time</summary>
          {historyOpen && <History code={account?.currency} />}
        </details>
      </Panel>
    </Page>
  );
}

function History({ code }: { code?: string }) {
  const [period, setPeriod] = useState<(typeof periods)[number][0]>("1M");
  const historyQuery = api.useQuery("get", "/portfolio/history", { params: { query: { period } } });
  const history = observed(historyQuery);
  const points = [
    ...new Map((history ?? []).map((point) => [Date.parse(point.time), point])).values(),
  ]
    .filter((p) => Number.isFinite(p.equity) && Number.isFinite(Date.parse(p.time)))
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  return (
    <>
      <fieldset className="consumer-periods" aria-label="History period">
        {periods.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={period === id ? "selected" : ""}
            aria-pressed={period === id}
            onClick={() => setPeriod(id)}
          >
            {label}
          </button>
        ))}
      </fieldset>
      {!history ? (
        <Unavailable name="account history" query={historyQuery} />
      ) : points.length < 2 || !code ? (
        <p className="consumer-empty">Not enough verified account history to show a chart.</p>
      ) : (
        <>
          <Suspense fallback={<p role="status">Loading chart…</p>}>
            <HistoryChart points={points} code={code} intraday={period === "1D"} />
          </Suspense>
          <p className="consumer-note">
            Account value includes deposits and withdrawals; it is not investment return.
          </p>
          <details className="consumer-details">
            <summary>Recorded values</summary>
            <ul className="consumer-history">
              {points.map((point) => (
                <li key={point.time}>
                  {period === "1D" ? time(point.time) : day(point.time)}{" "}
                  <strong>{currency(point.equity, code)}</strong>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </>
  );
}
