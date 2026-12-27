import { SegmentedControl } from "@blueprintjs/core";
import type { ColDef } from "ag-grid-community";
import { useMemo } from "react";
import { Link } from "react-router";
import { api } from "../api/client";
import { useAccountQuery, useOpenOrdersQuery, usePositionsQuery } from "../api/queries";
import type { components } from "../api/schema";
import {
  moneyCell,
  numClass,
  percentCell,
  quantityCell,
  signedMoneyCell,
  signedPercentCell,
  toneClass,
} from "../components/cells";
import { Disclosure } from "../components/Disclosure";
import { ActionInbox } from "../components/desk/ActionInbox";
import { AutopilotOverview } from "../components/desk/AutopilotOverview";
import { DeskBrief } from "../components/desk/DeskBrief";
import { Readiness } from "../components/desk/Readiness";
import { RiskStatusStrip } from "../components/desk/RiskStatusStrip";
import type { Mark, Point } from "../components/EquityChart";
import { Figure } from "../components/Figure";
import { Grid } from "../components/Grid";
import { PageHeader } from "../components/PageHeader";
import { PortfolioPnlChart } from "../components/portfolio/PortfolioPnlChart";
import { PortfolioPnlHeatmap } from "../components/portfolio/PortfolioPnlHeatmap";
import { computeLiveEquityFromStream, type Period } from "../components/portfolio/portfolioMetrics";
import { StreamingEquityChart } from "../components/portfolio/StreamingEquityChart";
import { usePortfolioPnlStream } from "../components/portfolio/usePortfolioPnlStream";
import { SectionCard } from "../components/SectionCard";
import { StateView } from "../components/StateView";
import { money, signedMoney, signedPercent, tone } from "../format";
import { usePref } from "../shell/prefs";
import { useSymbolDrawer } from "../shell/symbolDrawer";
import { useDark } from "../shell/theme";
import { useStream } from "../stream/store";
import { Recovery } from "./Recovery";

type Position = components["schemas"]["Position"];
const BARS: Record<Period, { timeframe: "5Min" | "1Hour" | "1Day"; limit: number; days: number }> =
  {
    "1D": { timeframe: "5Min", limit: 100, days: 1 },
    "1W": { timeframe: "1Hour", limit: 60, days: 7 },
    "1M": { timeframe: "1Day", limit: 25, days: 31 },
    "3M": { timeframe: "1Day", limit: 70, days: 92 },
    "1A": { timeframe: "1Day", limit: 260, days: 366 },
  };
const OPEN = ["new", "accepted", "partially_filled", "held", "pending_new"];

export interface Row extends Position {
  price: number;
  value: number;
  weight: number;
  gain_pct: number | null;
}

export function positionRows(
  positions: Position[],
  equity: number,
  quotes: Record<string, { bid_price: number; ask_price: number }>,
): Row[] {
  return positions
    .filter((position) => Math.abs(position.market_value) >= 0.01)
    .map((position) => {
      const quote = quotes[position.symbol] ?? quotes[position.symbol.replace(/USD$/, "/USD")];
      const live =
        quote && quote.bid_price > 0 && quote.ask_price > 0
          ? (quote.bid_price + quote.ask_price) / 2
          : null;
      const price = live ?? position.current_price;
      const value = position.qty * price;
      const cost = position.qty * position.avg_entry_price;
      return {
        ...position,
        price,
        value,
        unrealized_pl: value - cost,
        weight: equity ? value / equity : 0,
        gain_pct: cost ? (value - cost) / cost : null,
      };
    })
    .sort((a, b) => b.value - a.value);
}

export const POSITION_COLUMNS: ColDef<Row>[] = [
  { field: "symbol", headerName: "Symbol", pinned: "left", minWidth: 90 },
  {
    field: "qty",
    headerName: "Qty",
    valueFormatter: quantityCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "avg_entry_price",
    headerName: "Avg cost",
    valueFormatter: moneyCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "price",
    headerName: "Price",
    valueFormatter: moneyCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "value",
    headerName: "Value",
    valueFormatter: moneyCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "unrealized_pl",
    headerName: "P&L",
    valueFormatter: signedMoneyCell,
    cellClass: toneClass,
    type: "rightAligned",
  },
  {
    field: "gain_pct",
    headerName: "P&L %",
    valueFormatter: signedPercentCell,
    cellClass: toneClass,
    type: "rightAligned",
  },
  {
    field: "weight",
    headerName: "Weight",
    valueFormatter: percentCell,
    cellClass: numClass,
    type: "rightAligned",
  },
];

export function dailyMarks(
  fills: { time: string; side: "buy" | "sell"; symbol: string }[],
): Mark[] {
  const days = new Map<string, { time: string; side: "buy" | "sell"; symbols: Set<string> }>();
  for (const fill of fills) {
    const key = `${fill.time.slice(0, 10)}-${fill.side}`;
    const found = days.get(key) ?? { time: fill.time, side: fill.side, symbols: new Set<string>() };
    found.symbols.add(fill.symbol);
    if (fill.time < found.time) found.time = fill.time;
    days.set(key, found);
  }
  return [...days.values()].map((day) => ({
    time: day.time,
    side: day.side,
    text: [...day.symbols].sort().join(" "),
  }));
}

function Equity({
  liveEquity,
  streamConnected,
}: {
  liveEquity: number | null;
  streamConnected: boolean;
}) {
  const dark = useDark();
  const [period, setPeriod] = usePref<Period>("dashboard-period", "1M");
  const bars = BARS[period];
  const history = api.useQuery("get", "/portfolio/history", { params: { query: { period } } });
  const spy = api.useQuery("get", "/market/bars", {
    params: { query: { symbol: "SPY", timeframe: bars.timeframe, limit: bars.limit } },
  });
  const fills = api.useQuery("get", "/ledger/fills", {
    params: { query: { days: bars.days, limit: 500 } },
  });
  const equity = useMemo<Point[]>(
    () => (history.data ?? []).map((point) => ({ time: point.time, value: point.equity })),
    [history.data],
  );
  const first = equity[0]?.time;
  const benchmark = useMemo<Point[]>(
    () =>
      (spy.data ?? [])
        .filter((bar) => !first || bar.time >= first)
        .map((bar) => ({ time: bar.time, value: bar.close })),
    [spy.data, first],
  );
  const marks = useMemo<Mark[]>(
    () => dailyMarks((fills.data ?? []).filter((fill) => !first || fill.time >= first)),
    [fills.data, first],
  );
  if (history.isError) {
    return (
      <SectionCard title="Portfolio performance">
        <StateView
          state="unavailable"
          message="Portfolio history is unavailable."
          onRetry={() => history.refetch()}
        />
      </SectionCard>
    );
  }
  return (
    <StreamingEquityChart
      equity={equity}
      benchmark={benchmark}
      marks={marks}
      liveEquity={liveEquity}
      streamConnected={streamConnected}
      period={period}
      onPeriodChange={setPeriod}
      dark={dark}
      loading={history.isLoading}
    />
  );
}

export function Dashboard() {
  const dark = useDark();
  const openSymbol = useSymbolDrawer();
  const [holdingsView, setHoldingsView] = usePref<"pnl" | "positions">(
    "dashboard-holdings-view",
    "pnl",
  );
  const account = useAccountQuery();
  const positions = usePositionsQuery();
  const orders = useOpenOrdersQuery();
  const stream = useStream();
  const data = account.isError ? undefined : account.data;
  const pnlStream = usePortfolioPnlStream({
    apiPositions: positions.isError ? undefined : positions.data,
    apiEquity: data?.equity,
    quotes: stream.quotes,
    loading: positions.isLoading,
  });

  const liveEquity = useMemo(() => {
    if (data?.equity == null || positions.isError || !positions.data || !stream.connected)
      return null;
    return computeLiveEquityFromStream(data.equity, positions.data ?? [], stream.quotes);
  }, [data?.equity, positions.data, positions.isError, stream.connected, stream.quotes]);

  const rows = pnlStream.rows;
  const topRows = useMemo(() => rows.slice(0, 6), [rows]);
  const invested = rows.reduce((sum, row) => sum + Math.abs(row.value), 0);
  const open = (orders.data ?? []).filter((order) => OPEN.includes(order.status)).length;

  const displayEquity = liveEquity ?? data?.equity ?? null;
  const displayDayPl = data?.day_pl ?? null;
  const displayDayPct = data != null ? data.day_pl_pct / 100 : null;
  const displayCash = data?.cash ?? null;
  const displayBuyingPower = data?.buying_power ?? null;

  return (
    <div className="stack">
      <PageHeader title="Overview" />
      <div className="dashboard">
        <Recovery />
        <div className="stack">
          <ActionInbox
            dayPl={account.isError ? null : displayDayPl}
            lastEquity={account.isError ? null : data?.last_equity}
          />
          <div className="overview-primary">
            <AutopilotOverview />
            {account.isLoading && !data ? (
              <StateView state="loading" rows={1} title="Loading account summary" />
            ) : account.isError && !data ? (
              <StateView
                state="unavailable"
                title="Portfolio summary unavailable"
                message="Broker account balances are unavailable while offline."
                onRetry={() => account.refetch()}
              />
            ) : (
              <section className="panel strip" aria-label="Portfolio summary">
                <Figure
                  lead
                  label="Account value"
                  value={money(displayEquity)}
                  note={signedPercent(displayDayPct)}
                />
                <Figure label="Today" value={signedMoney(displayDayPl)} tone={tone(displayDayPl)} />
                <Figure label="Cash available" value={money(displayCash)} />
                <Figure label="Buying power" value={money(displayBuyingPower)} />
                <Figure
                  label="Positions"
                  value={positions.isError || !positions.data ? "—" : rows.length}
                />
                <Figure label="Open orders" value={orders.isError || !orders.data ? "—" : open} />
              </section>
            )}
          </div>
          <Equity liveEquity={liveEquity} streamConnected={stream.connected} />
          <Readiness />
          <section className="panel row" aria-label="Decision history">
            <strong className="grow">Investment decisions and outcomes</strong>
            <Link to="/command-center">View activity</Link>
          </section>
          <Disclosure title="Portfolio details and risk metrics">
            {displayEquity != null &&
            displayDayPl != null &&
            data?.last_equity != null &&
            positions.data &&
            !positions.isError &&
            !account.isError ? (
              <RiskStatusStrip
                equity={displayEquity}
                invested={invested}
                dayPl={displayDayPl}
                lastEquity={data.last_equity}
              />
            ) : (
              <p className="caption muted m-0">Portfolio risk measurements unavailable.</p>
            )}
            <SectionCard
              id="holdings-overview"
              title={holdingsView === "pnl" ? "Portfolio P&L breakdown" : "Top positions"}
              actions={
                <>
                  <SegmentedControl
                    small
                    aria-label="Holdings view"
                    value={holdingsView}
                    onValueChange={(value) => setHoldingsView(value as "pnl" | "positions")}
                    options={[
                      { label: "P&L breakdown", value: "pnl" },
                      { label: `Top positions (${rows.length})`, value: "positions" },
                    ]}
                  />
                  <Link to="/positions" className="chart-link">
                    All positions
                  </Link>
                </>
              }
            >
              {positions.isLoading && rows.length === 0 ? (
                <StateView state="loading" rows={3} title="Loading positions" />
              ) : positions.isError && rows.length === 0 ? (
                <StateView
                  state="unavailable"
                  message="Positions unavailable while broker connection is offline."
                  onRetry={() => positions.refetch()}
                />
              ) : holdingsView === "pnl" ? (
                rows.length === 0 ? (
                  <StateView
                    state="empty"
                    icon="th-list"
                    message="No open positions in this account."
                  />
                ) : (
                  <PortfolioPnlChart
                    compact
                    embedded
                    items={pnlStream.items}
                    summary={pnlStream.summary}
                    dark={dark}
                    simulated={false}
                    paused={pnlStream.paused}
                    onSelectSymbol={(symbol) => openSymbol(symbol)}
                  />
                )
              ) : rows.length === 0 ? (
                <StateView
                  state="empty"
                  icon="th-list"
                  message="No open positions in this account."
                />
              ) : (
                <>
                  <Grid
                    rows={topRows}
                    columns={POSITION_COLUMNS}
                    rowId={(row) => row.symbol}
                    onRow={(row) => openSymbol(row.symbol)}
                    empty="No positions"
                    dark={dark}
                    ariaLabel="Top positions"
                  />
                  {rows.length > topRows.length ? (
                    <p className="muted m-0">
                      Showing top {topRows.length} of {rows.length} positions.{" "}
                      <Link to="/positions">View all positions</Link>
                    </p>
                  ) : null}
                </>
              )}
            </SectionCard>
            {positions.data && !positions.isError && data ? (
              <PortfolioPnlHeatmap
                items={pnlStream.items}
                summary={pnlStream.summary}
                dark={dark}
                simulated={false}
                paused={pnlStream.paused}
                onTogglePause={pnlStream.togglePause}
                onSelectSymbol={(symbol) => openSymbol(symbol)}
              />
            ) : null}
          </Disclosure>
          <Disclosure title="Session brief and journal">
            <DeskBrief
              positions={rows}
              equity={displayEquity}
              cash={displayCash}
              openOrdersCount={open}
            />
          </Disclosure>
        </div>
      </div>
    </div>
  );
}
