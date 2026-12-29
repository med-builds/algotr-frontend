import { Button, Callout } from "@blueprintjs/core";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { api, detail } from "../../api/client";
import {
  useAccountQuery,
  useAlertsQuery,
  useDecisionsQuery,
  useOpenOrdersQuery,
} from "../../api/queries";
import type { components } from "../../api/schema";
import { quantity, time } from "../../format";
import { useDetailLevel } from "../../shell/detailLevel";
import { currency, observed } from "./model";
import { DecisionRow, EvidenceNote, LinkAction, Page, Panel, Pill, Unavailable } from "./shared";

type Schema = components["schemas"];

function Trace({ id }: { id: string }) {
  const query = api.useQuery("get", "/intelligence/decisions/{decision_id}/trace", {
    params: { path: { decision_id: id } },
  });
  const trace = observed(query);
  if (!trace) return <Unavailable name="linked execution records" query={query} />;
  return (
    <div className="consumer-trace">
      {trace.commands.length ? (
        trace.commands.map((item, index) => (
          <div className="consumer-item" key={item.command?.id ?? index}>
            <strong>
              {item.command
                ? `Execution request: ${item.command.status}`
                : "Request record unavailable"}
            </strong>
            {item.command?.error && <p>{item.command.error}</p>}
            {item.events.map((event) => (
              <p key={event.id}>
                {time(event.time)} · {event.status}
              </p>
            ))}
            {item.node_orders.map((order) => (
              <p key={order.client_order_id}>
                {order.instrument_id} · {order.status} · filled {order.filled_qty} of{" "}
                {order.quantity}
              </p>
            ))}
            {item.fills.length ? (
              item.fills.map((fill) => (
                <p key={fill.trade_id}>
                  <strong>Recorded fill</strong> · {fill.side} {fill.quantity} {fill.instrument_id}{" "}
                  at {fill.price} · {time(fill.time)}
                </p>
              ))
            ) : (
              <p>No linked fill records returned.</p>
            )}
            <details className="consumer-details">
              <summary>Record identifiers</summary>
              <p>Request: {item.command?.id ?? "Unavailable"}</p>
              {item.node_orders.map((order) => (
                <p key={order.client_order_id}>{order.client_order_id}</p>
              ))}
            </details>
          </div>
        ))
      ) : (
        <p>
          No execution requests linked to this decision in the returned records. This does not rule
          out unrelated broker activity.
        </p>
      )}
    </div>
  );
}

function DecisionDetails({ decision }: { decision: Schema["TradeDecision"] }) {
  const [level] = useDetailLevel();
  const detailed = level === "detailed";
  const [open, setOpen] = useState(detailed);
  return (
    <details className="consumer-details" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Why this decision? View linked execution</summary>
      <p>
        <strong>Risk check:</strong>{" "}
        {decision.risk_assessment?.approved === true
          ? "Reported approved"
          : "Not approved or unavailable"}
      </p>
      {[...new Set(decision.risk_assessment?.reasons ?? [])].map((reason) => (
        <p key={reason}>{reason}</p>
      ))}
      <p>
        <strong>Shariah check:</strong>{" "}
        {decision.shariah_assessment?.allowed === true
          ? "Reported eligible"
          : "Not eligible or unavailable"}{" "}
        · {decision.shariah_assessment?.rationale ?? "No screening explanation recorded"}
      </p>
      <p>
        <strong>Strategy:</strong> {decision.strategy}
      </p>
      {open && <Trace id={decision.id} />}
      <details className="consumer-details" open={detailed || undefined}>
        <summary>Technical evidence</summary>
        <pre>
          {JSON.stringify(
            {
              id: decision.id,
              regime: decision.market_regime,
              data: decision.data_reliability,
              evidence: decision.evidence_refs,
              risk: decision.risk_assessment,
              shariah: decision.shariah_assessment,
            },
            null,
            2,
          )}
        </pre>
      </details>
    </details>
  );
}

function Decisions() {
  const decisionsQuery = useDecisionsQuery(20);
  const decisions = observed(decisionsQuery);
  return (
    <>
      <EvidenceNote />
      <Panel title="Recent decisions">
        {!decisions ? (
          <Unavailable name="decision history" query={decisionsQuery} />
        ) : decisions.length ? (
          decisions.map((decision) => (
            <DecisionRow key={decision.id} decision={decision}>
              <DecisionDetails decision={decision} />
            </DecisionRow>
          ))
        ) : (
          <p className="consumer-empty">No recorded decisions yet.</p>
        )}
      </Panel>
    </>
  );
}

function Orders() {
  const ordersQuery = useOpenOrdersQuery();
  const account = observed(useAccountQuery());
  const orders = observed(ordersQuery);
  const [recordsOpen, setRecordsOpen] = useState(false);
  return (
    <>
      <Panel title="Recent broker orders" action={<LinkAction to="/orders">All orders</LinkAction>}>
        {!orders ? (
          <Unavailable name="broker order history" query={ordersQuery} />
        ) : orders.length ? (
          orders.slice(0, 20).map((order) => (
            <div className="consumer-item" key={order.id}>
              <div className="consumer-item-top">
                <strong>
                  {order.side === "buy" ? "Buy" : order.side === "sell" ? "Sell" : order.side}{" "}
                  {order.symbol}
                </strong>
                <Pill>{order.status.replaceAll("_", " ")}</Pill>
              </div>
              <p>
                {order.submitted_at ? time(order.submitted_at) : "Submission time unavailable"} ·
                Filled {quantity(order.filled_qty)}
                {order.filled_avg_price != null
                  ? ` at ${currency(order.filled_avg_price, account?.currency)} average`
                  : ""}
              </p>
              {order.note && <p>{order.note}</p>}
            </div>
          ))
        ) : (
          <p className="consumer-empty">No broker orders reported in the returned history.</p>
        )}
      </Panel>
      <Panel title="Execution records">
        <details
          className="consumer-details"
          onToggle={(event) => setRecordsOpen(event.currentTarget.open)}
        >
          <summary>Show automation execution records</summary>
          {recordsOpen && <ExecutionRecords />}
        </details>
      </Panel>
    </>
  );
}

function ExecutionRecords() {
  const batchQuery = api.useQuery("get", "/systematic/execution-trace", {
    params: { query: { limit: 20 } },
  });
  const batches = observed(batchQuery);
  return (
    <Panel
      title="Automation execution records"
      action={<LinkAction to="/blotter">Execution details</LinkAction>}
    >
      {!batches ? (
        <Unavailable name="automation execution records" query={batchQuery} />
      ) : batches.length ? (
        batches.map((batch) => (
          <details className="consumer-details consumer-check" key={batch.id}>
            <summary>
              <span>{time(batch.time)}</span>
              <Pill>{batch.command?.status ?? "No linked request status"}</Pill>
            </summary>
            <p>{batch.detail ?? "No additional explanation recorded."}</p>
            {[...new Set(batch.notes)].map((note) => (
              <p key={note}>{note}</p>
            ))}
            <p>
              Batch: {batch.target_batch_id ?? "Not linked"} · Request:{" "}
              {batch.command_id ?? "Not linked"}
            </p>
            {batch.events.map((event) => (
              <p key={event.id}>
                {time(event.time)} · {event.status}
              </p>
            ))}
            <details className="consumer-details">
              <summary>Recorded order and target evidence</summary>
              <pre>
                {JSON.stringify(
                  { targets: batch.targets, orders: batch.orders, weights: batch.weights },
                  null,
                  2,
                )}
              </pre>
            </details>
          </details>
        ))
      ) : (
        <p className="consumer-empty">No automation execution records returned.</p>
      )}
    </Panel>
  );
}

function AlertList() {
  const query = useAlertsQuery();
  const client = useQueryClient();
  const [feedback, setFeedback] = useState("");
  const ack = api.useMutation("post", "/alerts/{alert_id}/ack", {
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["get", "/alerts"] });
      setFeedback("Acknowledged. This does not resolve the underlying protection issue.");
    },
  });
  const alerts = observed(query);
  const openCritical = (alert: NonNullable<typeof alerts>[number]) =>
    alert.tier === "P0" && !alert.cleared && !alert.acknowledged;
  const sorted = alerts
    ? [...alerts].sort(
        (a, b) =>
          Number(openCritical(b)) - Number(openCritical(a)) ||
          Date.parse(b.time) - Date.parse(a.time),
      )
    : undefined;
  return (
    <Panel title="Alerts" action={<LinkAction to="/settings">Preferences</LinkAction>}>
      {!sorted ? (
        <Unavailable name="alerts" query={query} />
      ) : sorted.length ? (
        sorted.map((alert) => (
          <div className="consumer-item" key={alert.id}>
            <div className="consumer-item-top">
              <strong>{alert.title}</strong>
              <Pill
                tone={
                  alert.cleared || alert.acknowledged
                    ? "neutral"
                    : alert.tier === "P0" || alert.severity === "critical"
                      ? "danger"
                      : alert.severity === "warning"
                        ? "warning"
                        : "neutral"
                }
              >
                {alert.cleared
                  ? "Cleared"
                  : alert.acknowledged
                    ? "Acknowledged"
                    : alert.tier === "P0" || alert.severity === "critical"
                      ? "Critical"
                      : alert.severity === "warning" || alert.severity === "anomaly"
                        ? "Needs attention"
                        : "Information"}
              </Pill>
            </div>
            <p className="consumer-note">{time(alert.time)}</p>
            {alert.detail && <p>{alert.detail}</p>}
            {openCritical(alert) && (
              <div className="consumer-actions">
                <Button
                  disabled={ack.isPending}
                  onClick={() => {
                    setFeedback("");
                    ack.mutate({ params: { path: { alert_id: alert.id } } });
                  }}
                >
                  Acknowledge
                </Button>
                <LinkAction to="/risk">Review protection</LinkAction>
              </div>
            )}
          </div>
        ))
      ) : (
        <p className="consumer-empty">No alerts returned.</p>
      )}
      {ack.error && <Callout intent="danger">{detail(ack.error)}</Callout>}
      {feedback && <p role="status">{feedback}</p>}
    </Panel>
  );
}

const views = [
  { id: "decisions", label: "Decisions" },
  { id: "orders", label: "Orders" },
  { id: "alerts", label: "Alerts" },
] as const;

export default function Activity() {
  const [params, setParams] = useSearchParams();
  const [level] = useDetailLevel();
  const view = views.find((item) => item.id === params.get("view"))?.id ?? "decisions";
  return (
    <Page title="Activity">
      <nav className="consumer-tabbar" aria-label="Activity views">
        {views.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={view === item.id}
            onClick={() =>
              setParams((current) => {
                const next = new URLSearchParams(current);
                if (item.id === "decisions") next.delete("view");
                else next.set("view", item.id);
                return next;
              })
            }
          >
            {item.label}
          </button>
        ))}
      </nav>
      {level === "detailed" && (
        <p className="consumer-note">
          Detailed view shows recorded checks, execution links and timestamps. Broker orders remain
          separate from strategy decisions.
        </p>
      )}
      {view === "decisions" ? <Decisions /> : view === "orders" ? <Orders /> : <AlertList />}
    </Page>
  );
}
