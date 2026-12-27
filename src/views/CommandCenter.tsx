import { Drawer, DrawerSize, HTMLSelect, HTMLTable, Tag } from "@blueprintjs/core";
import type { ColDef } from "ag-grid-community";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { api } from "../api/client";
import {
  useAccountQuery,
  useAutomationQuery,
  usePositionsQuery,
  useSystematicAgentsQuery,
  useSystematicOverviewQuery,
  useSystemConnectionQuery,
} from "../api/queries";
import type { components } from "../api/schema";
import { numClass } from "../components/cells";
import { Disclosure } from "../components/Disclosure";
import { IntelligenceOverview } from "../components/desk/IntelligenceOverview";
import { Grid } from "../components/Grid";
import { AutonomousExecution } from "../components/intelligence/ExecutionTrace";
import { Loadable } from "../components/Loadable";
import { useNodeHeartbeat } from "../components/NodeHeartbeat";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { StatusBadge } from "../components/StatusBadge";
import { money, percent, signedMoney, signedPercent, time, tone as toneOf } from "../format";
import { useEffectiveReducedMotion, usePref } from "../shell/prefs";
import { useDark } from "../shell/theme";
import { useStream } from "../stream/store";
import { ConfidenceBadge, confidenceOf, useConfidence } from "./confidence";
import { Detail } from "./Signals";
import { type Explanations, type Signal, signalsOf } from "./xai";

function Tile({
  label,
  value,
  note,
  className,
  to,
  tint,
  children,
}: {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  className?: string;
  to: string;
  tint?: "gain" | "loss" | "flat";
  children?: React.ReactNode;
}) {
  return (
    <Link to={to} className={`panel tile tile-link ${tint ? `tint-${tint}` : ""}`}>
      <span className="figure-label">{label}</span>
      <span className={`tile-value num ${className ?? ""}`}>{value}</span>
      {note ? <span className="muted tile-note">{note}</span> : null}
      {children}
    </Link>
  );
}

function Spark({ points, positive }: { points: number[]; positive: boolean }) {
  if (points.length < 2) return null;
  const low = Math.min(...points);
  const high = Math.max(...points);
  const span = high - low || 1;
  const path = points
    .map(
      (value, index) =>
        `${(index / (points.length - 1)) * 100},${30 - ((value - low) / span) * 28}`,
    )
    .join(" ");
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="spark" aria-hidden="true">
      <polyline points={path} className={positive ? "spark-gain" : "spark-loss"} />
    </svg>
  );
}

function Vitals() {
  const account = useAccountQuery();
  const positions = usePositionsQuery();
  const overview = useSystematicOverviewQuery();
  const intraday = api.useQuery(
    "get",
    "/portfolio/history",
    { params: { query: { period: "1D" } } },
    { refetchInterval: 60_000 },
  );
  const automation = useAutomationQuery();
  const data = account.data;
  const strategies = overview.data?.strategies ?? [];
  const paused = new Set(automation.data?.config.paused ?? []);
  const running = strategies.filter((item) => item.active && !paused.has(item.spec.name)).length;
  const errors = strategies.filter((item) => item.error).length;
  const state = automation.data?.kill_state;
  const halted = automation.data?.halted;
  const held = positions.data ?? [];
  const net = held.reduce((sum, item) => sum + item.market_value, 0);
  const curve = (intraday.data ?? []).map((point) => point.equity);
  const pnl = toneOf(data?.day_pl);
  return (
    <div className="tiles">
      <Tile
        to="/dashboard"
        label="Daily P&L"
        value={signedMoney(data?.day_pl)}
        className={pnl}
        tint={pnl}
        note={signedPercent(data ? data.day_pl_pct / 100 : null)}
      >
        <Spark points={curve} positive={(data?.day_pl ?? 0) >= 0} />
      </Tile>
      <Tile
        to="/positions"
        label="Open positions"
        value={held.length}
        note={`net exposure ${money(net)}`}
      />
      <Tile
        to="/strategies"
        label="Active strategies"
        value={
          <span className="row row-md">
            <span title="running">
              {overview.data ? running + (overview.data.ensemble_active ? 1 : 0) : "—"}
            </span>
            <span className="muted" title="paused">
              {paused.size}
            </span>
            <span className={errors ? "loss" : "muted"} title="error">
              {errors}
            </span>
          </span>
        }
        note="running · paused · error"
      />
      <Tile
        to="/risk"
        label="Risk state"
        value={
          <StatusBadge
            kind="risk"
            value={halted ? "halted" : (state ?? "unavailable")}
            label={halted ? "Halted" : (state ?? "Offline")}
          />
        }
        note={`drawdown ${percent(automation.data?.book.drawdown)}`}
      />
    </div>
  );
}

type ActivityEvent = components["schemas"]["app__activity__Event"];

const KIND_VIEW: Record<string, { path: string; label: string }> = {
  order: { path: "/orders", label: "Orders" },
  fill: { path: "/blotter", label: "Trade blotter" },
  run: { path: "/strategies", label: "Strategies" },
  risk: { path: "/risk", label: "Risk" },
  signal: { path: "/signals", label: "Signals and XAI" },
  research: { path: "/research", label: "Research" },
  system: { path: "/audit", label: "Audit log" },
};

export function tone(event: { kind: string; level: string; title: string }): string {
  if (event.level === "error") return "ev-error";
  if (event.level === "warn") return "ev-warn";
  if (event.kind === "fill" || /\bok\b|accepted|filled/i.test(event.title)) return "ev-ok";
  return "ev-info";
}

function Activity() {
  const reducedMotion = useEffectiveReducedMotion();
  const [kind, setKind] = usePref<string>("dashboard-feed-kind", "all");
  const [hours, setHours] = useState(72);
  const activity = api.useQuery(
    "get",
    "/activity",
    { params: { query: { hours } } },
    { refetchInterval: 10_000 },
  );
  const list = useRef<HTMLUListElement>(null);
  const [chosen, setChosen] = useState<ActivityEvent>();
  const events = (activity.data ?? []).filter((event) => kind === "all" || event.kind === kind);
  const newest = events[0]?.time;
  useEffect(() => {
    if (newest) {
      list.current?.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    }
  }, [newest, reducedMotion]);
  const view = chosen ? KIND_VIEW[chosen.kind] : undefined;
  return (
    <SectionCard
      id="cc-activity"
      title="Activity log"
      className="stack"
      actions={
        <>
          <HTMLSelect
            aria-label="Activity time range"
            value={hours}
            onChange={(event) => setHours(Number(event.currentTarget.value))}
            options={[
              { value: 24, label: "Last 24 hours" },
              { value: 72, label: "Last 72 hours" },
            ]}
          />
          <HTMLSelect
            aria-label="Event type"
            value={kind}
            onChange={(event) => setKind(event.currentTarget.value)}
            options={[
              { value: "all", label: "All events" },
              ...Object.keys(KIND_VIEW).map((value) => ({
                value,
                label: value[0]?.toUpperCase() + value.slice(1),
              })),
            ]}
          />
        </>
      }
    >
      <Loadable
        query={activity}
        rows={8}
        isEmpty={events.length === 0}
        empty="No matching events in this time range"
        emptyIcon="timeline-events"
      >
        <ul className="feed cc-feed" ref={list} aria-live="polite">
          {events.map((event) => (
            <li key={`${event.time}-${event.title}`} className={tone(event)}>
              <time className="num muted" dateTime={event.time}>
                {time(event.time)}
              </time>
              <Tag minimal>{event.kind}</Tag>
              <button
                type="button"
                className="rung-button ev-text"
                onClick={() => setChosen(event)}
              >
                {event.title}
                {event.detail ? <span className="muted"> · {event.detail}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      </Loadable>
      <Drawer
        isOpen={Boolean(chosen)}
        onClose={() => setChosen(undefined)}
        size={DrawerSize.SMALL}
        title={chosen?.title}
      >
        {chosen ? (
          <div className="drawer-pad stack">
            <HTMLTable compact>
              <tbody>
                <tr>
                  <td>Time</td>
                  <td className="num">{time(chosen.time)}</td>
                </tr>
                <tr>
                  <td>Kind</td>
                  <td>{chosen.kind}</td>
                </tr>
                <tr>
                  <td>Level</td>
                  <td>{chosen.level}</td>
                </tr>
              </tbody>
            </HTMLTable>
            {chosen.detail ? <p>{chosen.detail}</p> : null}
            {view ? <Link to={view.path}>Open {view.label}</Link> : null}
          </div>
        ) : null}
      </Drawer>
    </SectionCard>
  );
}

interface AgentSignalRow extends Signal {
  confidence: number | null;
}

function Signals() {
  const dark = useDark();
  const ppo = api.useQuery("get", "/systematic/agents/{algorithm}/explanations", {
    params: { path: { algorithm: "ppo" }, query: { limit: 10 } },
  });
  const sac = api.useQuery("get", "/systematic/agents/{algorithm}/explanations", {
    params: { path: { algorithm: "sac" }, query: { limit: 10 } },
  });
  const a2c = api.useQuery("get", "/systematic/agents/{algorithm}/explanations", {
    params: { path: { algorithm: "a2c" }, query: { limit: 10 } },
  });
  const found = useMemo(
    () => [ppo.data, sac.data, a2c.data].filter((item): item is Explanations => Boolean(item)),
    [ppo.data, sac.data, a2c.data],
  );
  const sure = useConfidence();
  const signals = useMemo<AgentSignalRow[]>(
    () =>
      found
        .flatMap(signalsOf)
        .filter((signal) => signal.direction !== "Hold")
        .sort((a, b) => b.decided.localeCompare(a.decided))
        .slice(0, 8)
        .map((signal) => ({ ...signal, confidence: confidenceOf(sure, signal) })),
    [found, sure],
  );
  const [chosen, setChosen] = useState<Signal>();
  const explanations = found.find((item) => item.algorithm === chosen?.algorithm);
  const agents = useSystematicAgentsQuery();
  const weights = Object.entries(agents.data?.status.ensemble ?? {});

  const columns = useMemo<ColDef<AgentSignalRow>[]>(
    () => [
      { field: "decided", headerName: "Day", cellClass: numClass, minWidth: 96 },
      {
        field: "algorithm",
        headerName: "Agent",
        minWidth: 74,
        valueFormatter: (p) => String(p.value).toUpperCase(),
      },
      {
        field: "symbol",
        headerName: "Signal",
        minWidth: 110,
        valueGetter: (p) => (p.data ? `${p.data.direction} ${p.data.symbol}` : ""),
        cellClass: (p) => (p.data?.direction === "Buy" ? "gain" : "loss"),
      },
      {
        field: "weight",
        headerName: "Weight",
        type: "rightAligned",
        cellClass: numClass,
        minWidth: 76,
        valueFormatter: (p) => percent(p.value as number | null | undefined, 0),
      },
      {
        field: "change",
        headerName: "Change",
        type: "rightAligned",
        cellClass: numClass,
        minWidth: 78,
        valueFormatter: (p) => signedPercent(p.value as number | null | undefined, 0),
      },
      {
        field: "confidence",
        headerName: "Conf.",
        type: "rightAligned",
        minWidth: 92,
        cellRenderer: (p: { value?: number | null }) => <ConfidenceBadge value={p.value ?? null} />,
      },
    ],
    [],
  );

  return (
    <SectionCard
      id="cc-agent-signals"
      title="Agent signals"
      actions={<Link to="/signals">All signals</Link>}
    >
      {weights.length ? (
        <div>
          <div className="mix" role="img" aria-label="Ensemble weights">
            {weights.map(([name, weight]) => (
              <span key={name} className={`mix-${name}`} style={{ flexGrow: weight }} />
            ))}
          </div>
          <span className="muted num">
            Ensemble weights:{" "}
            {weights
              .map(([name, weight]) => `${name.toUpperCase()} ${percent(weight, 0)}`)
              .join(" · ")}
          </span>
        </div>
      ) : null}
      <Loadable
        query={{
          isLoading: ppo.isLoading && sac.isLoading && a2c.isLoading,
          isError: ppo.isError && sac.isError && a2c.isError,
          error: ppo.error ?? sac.error ?? a2c.error,
          refetch: () => {
            void ppo.refetch();
            void sac.refetch();
            void a2c.refetch();
          },
        }}
        rows={4}
        isEmpty={signals.length === 0}
        empty="No buy or sell signals in the last ten decisions"
        emptyIcon="predictive-analysis"
      >
        <Grid
          rows={signals}
          columns={columns}
          rowId={(row) => row.key}
          onRow={(row) => setChosen(row)}
          dark={dark}
          empty="No buy or sell signals in the last ten decisions"
          ariaLabel="Recent agent signals"
        />
      </Loadable>
      <p className="muted m-0">
        A move of 2 points or more reads as Buy or Sell; confidence is how often the agent&apos;s
        own stochastic policy makes the same move. Agents trade only after passing deterministic
        risk and Shariah gates.
      </p>
      <Drawer
        isOpen={Boolean(chosen)}
        onClose={() => setChosen(undefined)}
        size={DrawerSize.STANDARD}
        title={
          chosen ? `${chosen.algorithm.toUpperCase()} ${chosen.symbol}, ${chosen.decided}` : ""
        }
      >
        {chosen && explanations ? (
          <div className="drawer-pad scroll-y">
            <Detail signal={chosen} explanations={explanations} traded={false} />
          </div>
        ) : null}
      </Drawer>
    </SectionCard>
  );
}

function Connection() {
  const connection = useSystemConnectionQuery();
  const node = useNodeHeartbeat();
  const stream = useStream();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const found = connection.data;
  const tick = stream.last ? Math.max(0, (now - stream.last) / 1000) : null;
  const down = !stream.connected || Object.values(found?.connected ?? {}).some((value) => !value);
  const stale = (tick ?? 0) > 60 || (found?.heartbeat_seconds ?? 0) > 60;
  return (
    <SectionCard
      id="cc-connection"
      title="Alpaca connection & node telemetry"
      tone={down ? "bad" : stale ? "warn" : "default"}
      badge={
        <StatusBadge
          kind="connectivity"
          value={down ? "offline" : stale ? "degraded" : "connected"}
          compact
        />
      }
      actions={<Link to="/system">System health</Link>}
    >
      <HTMLTable compact className="table-full">
        <tbody>
          <tr>
            <td>Terminal stream</td>
            <td>
              <StatusBadge
                kind="connectivity"
                value={stream.connected ? "connected" : "offline"}
                compact
              />
            </td>
          </tr>
          {(found?.streams ?? []).map((item) => (
            <tr key={item.name}>
              <td>Alpaca {item.name} stream</td>
              <td>
                <div className="m3-badge-row">
                  <StatusBadge
                    kind="connectivity"
                    value={found?.connected[item.name] ? "connected" : "offline"}
                    compact
                  />
                  <span className="muted num">
                    {item.reconnects} reconnects · {item.errors} errors
                  </span>
                </div>
              </td>
            </tr>
          ))}
          <tr>
            <td>Trading-node heartbeat</td>
            <td>
              <div className="m3-badge-row">
                <StatusBadge kind="connectivity" value={node.value} label={node.label} compact />
                <span className="muted caption">{node.detail}</span>
              </div>
            </td>
          </tr>
          <tr>
            <td>Last tick</td>
            <td className="num">
              {tick == null
                ? "none yet"
                : tick < 60
                  ? `${tick.toFixed(1)}s ago`
                  : time(new Date(stream.last ?? 0))}
            </td>
          </tr>
          <tr>
            <td>Last heartbeat</td>
            <td className="num">
              {found?.heartbeat_seconds == null
                ? "—"
                : `${found.heartbeat_seconds.toFixed(0)}s ago`}
            </td>
          </tr>
          <tr>
            <td>Orders submitted today</td>
            <td className="num">{found?.orders_today ?? 0}</td>
          </tr>
          <tr>
            <td>Order round trip</td>
            <td className="num">
              {found?.ack_ms == null
                ? "no orders timed yet"
                : `${found.ack_ms.toFixed(0)} ms median of ${found.ack_samples}`}
            </td>
          </tr>
          <tr>
            <td>Fill rate, last 100 orders</td>
            <td className="num">
              {percent(found?.fill_rate, 0)}
              <span className="muted">
                {" "}
                · {found?.orders.canceled ?? 0} canceled · {found?.orders.rejected ?? 0} rejected
              </span>
            </td>
          </tr>
        </tbody>
      </HTMLTable>
    </SectionCard>
  );
}

export function CommandCenter() {
  return (
    <div className="stack">
      <PageHeader title="Activity" />
      <IntelligenceOverview compact decisionsFirst />
      <Activity />
      <AutonomousExecution />
      <Disclosure title="Execution and system telemetry">
        <Vitals />
        <Connection />
      </Disclosure>
      <Disclosure title="Detailed model signals">
        <Signals />
      </Disclosure>
    </div>
  );
}
