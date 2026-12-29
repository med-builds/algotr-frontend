import { lazy, Suspense, useEffect, useState } from "react";
import { api } from "../../api/client";
import { useAccountQuery, usePositionsQuery } from "../../api/queries";
import { day, percent, quantity, signedPercent, time, tone } from "../../format";
import { useDetailLevel } from "../../shell/detailLevel";
import { usePref } from "../../shell/prefs";
import { useSymbolDrawer } from "../../shell/symbolDrawer";
import { type PositionSort, portfolioAllocation, sortPositions } from "./insights";
import { currency, observed } from "./model";
import { LinkAction, Page, Panel, Pill, Unavailable, Updated } from "./shared";

const HistoryChart = lazy(() => import("./HistoryChart"));

const periods = [
  ["1D", "Day"],
  ["1W", "Week"],
  ["1M", "Month"],
  ["3M", "3 months"],
  ["1A", "Year"],
] as const;

const sorts: { id: PositionSort; label: string }[] = [
  { id: "largest", label: "Largest" },
  { id: "gainers", label: "Gainers" },
  { id: "losers", label: "Losers" },
];

export default function Portfolio() {
  const [detailLevel] = useDetailLevel();
  const detailed = detailLevel === "detailed";
  const openSymbol = useSymbolDrawer();
  const [sortBy, setSortBy] = usePref<PositionSort>("standard-portfolio-sort", "largest");
  const accountQuery = useAccountQuery();
  const positionsQuery = usePositionsQuery();
  const account = observed(accountQuery);
  const positions = observed(positionsQuery);
  const [historyOpen, setHistoryOpen] = useState(detailed);
  useEffect(() => {
    if (detailed) setHistoryOpen(true);
  }, [detailed]);

  const allocation = portfolioAllocation(account, positions);
  const sortedPositions = positions ? sortPositions(positions, sortBy) : undefined;

  return (
    <Page
      title="Portfolio"
      description="What you own, how your capital is allocated, and how each holding is performing."
    >
      <Panel title="Account value" className="consumer-hero">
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
                  {allocation ? currency(allocation.invested, account.currency) : "—"}
                </strong>
              </div>
              <div className="consumer-kpi">
                <span>Holdings</span>
                <strong>
                  {positions ? new Intl.NumberFormat().format(positions.length) : "—"}
                </strong>
              </div>
            </div>
            {allocation && allocation.segments.length > 0 && (
              <section className="consumer-allocation" aria-label="Portfolio allocation">
                <div
                  className="consumer-allocation-bar"
                  role="img"
                  aria-label="Allocation breakdown"
                >
                  {allocation.segments.map((segment, index) => (
                    <span
                      key={segment.id}
                      className={`consumer-alloc-seg seg-${segment.kind === "cash" ? "cash" : segment.kind === "other" ? "other" : index}`}
                      style={{ width: `${Math.max(segment.share * 100, 1.5)}%` }}
                      title={`${segment.label}: ${percent(segment.share, 1)}`}
                    />
                  ))}
                </div>
                <div className="consumer-allocation-legend">
                  {allocation.segments.map((segment, index) =>
                    segment.kind === "holding" ? (
                      <button
                        type="button"
                        key={segment.id}
                        className="consumer-alloc-chip interactive"
                        onClick={() => openSymbol(segment.id)}
                      >
                        <span className={`consumer-alloc-dot seg-${index}`} aria-hidden="true" />
                        <strong>{segment.label}</strong>
                        <span>{percent(segment.share, 1)}</span>
                      </button>
                    ) : (
                      <span key={segment.id} className="consumer-alloc-chip">
                        <span
                          className={`consumer-alloc-dot seg-${segment.kind}`}
                          aria-hidden="true"
                        />
                        <span>{segment.label}</span>
                        <span>{percent(segment.share, 1)}</span>
                      </span>
                    ),
                  )}
                </div>
              </section>
            )}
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
        {sortedPositions && sortedPositions.length > 1 && (
          <fieldset className="consumer-filter-row" aria-label="Sort holdings">
            {sorts.map((option) => (
              <button
                key={option.id}
                type="button"
                className={sortBy === option.id ? "consumer-chip active" : "consumer-chip"}
                aria-pressed={sortBy === option.id}
                onClick={() => setSortBy(option.id)}
              >
                {option.label}
              </button>
            ))}
          </fieldset>
        )}
        {!sortedPositions ? (
          <Unavailable name="holdings" query={positionsQuery} />
        ) : sortedPositions.length ? (
          sortedPositions.map((position) => {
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
                  <div className="consumer-inline-title">
                    <strong>{position.symbol}</strong>
                    {weight != null && weight > 0 && (
                      <span className="consumer-weight-tag">{percent(weight, 1)}</span>
                    )}
                  </div>
                  <p>
                    {quantity(position.qty)}{" "}
                    {position.asset_class?.includes("crypto") ? "units" : "shares"} · Avg{" "}
                    {currency(position.avg_entry_price, account?.currency)} · Last{" "}
                    {currency(position.current_price, account?.currency)}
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
