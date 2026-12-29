import { Button, Callout, Icon, Spinner } from "@blueprintjs/core";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { percent, time } from "../../format";
import { isStandardPath } from "../../shell/experience";
import { useSymbolDrawer } from "../../shell/symbolDrawer";
import type { PortfolioAllocation } from "./insights";
import { type Decision, decisionLabel } from "./model";

export function Page({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="consumer-page">
      <header className="consumer-heading">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </header>
      {children}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`consumer-panel ${className}`} aria-label={title}>
      <div className="consumer-panel-heading">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function LinkAction({ to, children }: { to: string; children: ReactNode }) {
  const location = useLocation();
  return (
    <Link
      className="consumer-link"
      to={to}
      state={
        !isStandardPath(to)
          ? { standardReturn: location.pathname + location.search + location.hash }
          : undefined
      }
    >
      {children}
      <Icon icon="arrow-right" size={14} aria-hidden="true" />
    </Link>
  );
}

export function Pill({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger";
}) {
  return <span className={`consumer-pill ${tone}`}>{children}</span>;
}

export function Unavailable({
  name,
  query,
}: {
  name: string;
  query: { isPending: boolean; refetch: () => unknown };
}) {
  return query.isPending ? (
    <div className="consumer-empty" role="status">
      <Spinner size={20} /> Loading {name}…
    </div>
  ) : (
    <div className="consumer-empty" role="status">
      <span>Latest {name} unavailable.</span>
      <Button minimal icon="refresh" onClick={() => void query.refetch()}>
        Try again
      </Button>
    </div>
  );
}

export function Updated({ at }: { at: number }) {
  return <p className="consumer-note">Last received {time(new Date(at))}</p>;
}

export function SymbolButton({ symbol, className = "" }: { symbol: string; className?: string }) {
  const openSymbol = useSymbolDrawer();
  return (
    <button
      type="button"
      className={`consumer-symbol-btn ${className}`.trim()}
      aria-label={`Inspect ${symbol}`}
      onClick={(event) => {
        event.stopPropagation();
        openSymbol(symbol);
      }}
    >
      <strong>{symbol}</strong>
    </button>
  );
}

export function AllocationStrip({
  allocation,
}: {
  allocation: PortfolioAllocation | null | undefined;
}) {
  const openSymbol = useSymbolDrawer();
  if (!allocation || allocation.segments.length === 0) return null;
  return (
    <section className="consumer-allocation" aria-label="Portfolio allocation">
      <div className="consumer-allocation-bar" role="img" aria-label="Allocation breakdown">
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
              <span className={`consumer-alloc-dot seg-${segment.kind}`} aria-hidden="true" />
              <span>{segment.label}</span>
              <span>{percent(segment.share, 1)}</span>
            </span>
          ),
        )}
      </div>
    </section>
  );
}

export function DecisionRow({
  decision,
  children,
  badges,
  compact = false,
}: {
  decision: Decision;
  children?: ReactNode;
  badges?: ReactNode;
  compact?: boolean;
}) {
  const approved = decision.action === "authorize" && decision.authorized;
  return (
    <div className="consumer-item">
      <div className="consumer-item-top">
        <div>
          <SymbolButton symbol={decision.instrument} />
          <p>{time(decision.as_of)}</p>
        </div>
        <Pill tone={approved ? "success" : decision.action === "reject" ? "warning" : "neutral"}>
          {decisionLabel(decision)}
        </Pill>
      </div>
      {badges && <div className="consumer-badge-row">{badges}</div>}
      {!compact && <p>{decision.explanation || "No explanation recorded."}</p>}
      {children}
    </div>
  );
}

export function EvidenceNote() {
  return (
    <Callout compact icon="info-sign">
      A decision is not a trade. Every order requires separate cash, Shariah and risk approval; only
      broker execution evidence confirms a fill.
    </Callout>
  );
}
