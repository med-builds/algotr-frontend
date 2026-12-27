import { HTMLTable } from "@blueprintjs/core";
import { api } from "../../api/client";
import type { components } from "../../api/schema";
import { time } from "../../format";
import { Disclosure } from "../Disclosure";
import { Loadable } from "../Loadable";
import { SectionCard } from "../SectionCard";

type CommandTrace = components["schemas"]["CommandTrace"];

export function CommandEvidence({ trace }: { trace: CommandTrace }) {
  return (
    <div className="stack-sm">
      {trace.command ? (
        <div className="stack-xs">
          <strong>
            {trace.command.kind} · {trace.command.status}
          </strong>
          <span className="caption muted">
            {time(trace.command.created)} · {trace.command.source} · {trace.command.id}
          </span>
          {trace.command.error ? <p className="loss m-0">{trace.command.error}</p> : null}
        </div>
      ) : (
        <p className="muted m-0">Command record unavailable.</p>
      )}
      <strong>Command events</strong>
      {trace.events.length ? (
        <ul className="m-0 pl-4">
          {trace.events.map((event) => (
            <li key={event.id}>
              {time(event.time)} · {event.status}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted m-0">No recorded events.</p>
      )}
      <strong>Execution orders</strong>
      {trace.node_orders.length ? (
        <div style={{ overflowX: "auto" }}>
          <HTMLTable compact className="table-full num">
            <thead>
              <tr>
                <th>Order</th>
                <th>Side</th>
                <th>Status</th>
                <th>Quantity</th>
                <th>Filled</th>
              </tr>
            </thead>
            <tbody>
              {trace.node_orders.map((order) => (
                <tr key={order.client_order_id}>
                  <td>
                    {order.instrument_id}
                    <br />
                    <span className="caption muted">
                      {order.client_order_id}
                      {order.primary_id ? ` · child of ${order.primary_id}` : ""}
                    </span>
                  </td>
                  <td>{order.side}</td>
                  <td>{order.status}</td>
                  <td>{order.quantity}</td>
                  <td>{order.filled_qty}</td>
                </tr>
              ))}
            </tbody>
          </HTMLTable>
        </div>
      ) : (
        <p className="muted m-0">No recorded execution orders.</p>
      )}
      <strong>Recorded fills</strong>
      {trace.fills.length ? (
        <div style={{ overflowX: "auto" }}>
          <HTMLTable compact className="table-full num">
            <thead>
              <tr>
                <th>Time</th>
                <th>Order</th>
                <th>Side</th>
                <th>Quantity</th>
                <th>Price</th>
              </tr>
            </thead>
            <tbody>
              {trace.fills.map((fill) => (
                <tr key={fill.trade_id}>
                  <td>{time(fill.time)}</td>
                  <td>{fill.client_order_id}</td>
                  <td>{fill.side}</td>
                  <td>{fill.quantity}</td>
                  <td>{fill.price}</td>
                </tr>
              ))}
            </tbody>
          </HTMLTable>
        </div>
      ) : (
        <p className="muted m-0">No recorded fills.</p>
      )}
    </div>
  );
}

export function DecisionExecutionEvidence({ decisionId }: { decisionId: string }) {
  const query = api.useQuery(
    "get",
    "/intelligence/decisions/{decision_id}/trace",
    { params: { path: { decision_id: decisionId } } },
    { retry: false, refetchInterval: 30_000 },
  );
  const records = query.data?.decision_id === decisionId ? query.data.commands : undefined;
  return (
    <div className="stack-sm">
      <h3 className="panel-title m-0">Decision-to-execution trace</h3>
      <Loadable
        query={query}
        isUnavailable={!Array.isArray(records)}
        unavailable="Decision execution evidence unavailable."
        isEmpty={records?.length === 0}
        empty="No execution commands linked to this decision."
      >
        {records?.map((record, index) => (
          <Disclosure
            key={record.command?.id ?? index}
            title={
              record.command
                ? `${record.command.kind} · ${record.command.status}`
                : "Command evidence unavailable"
            }
          >
            <CommandEvidence trace={record} />
          </Disclosure>
        ))}
      </Loadable>
    </div>
  );
}

export function AutonomousExecution() {
  const query = api.useQuery(
    "get",
    "/systematic/execution-trace",
    { params: { query: { limit: 20 } } },
    { refetchInterval: 30_000 },
  );
  const records = Array.isArray(query.data) ? query.data : undefined;
  return (
    <SectionCard title="Autonomous execution">
      <Loadable
        query={query}
        isUnavailable={!records}
        unavailable="Arbitration evidence unavailable."
        isEmpty={records?.length === 0}
        empty="No recorded arbitration runs."
      >
        {records?.map((record) => (
          <Disclosure
            key={record.id}
            title={
              time(record.time) +
              " · " +
              (record.command?.status ??
                (record.command_id ? "Command evidence unavailable" : "No linked command"))
            }
          >
            <p className="m-0">{record.detail ?? "No additional run detail recorded."}</p>
            {record.notes.map((note) => (
              <p key={note} className="muted m-0">
                {note}
              </p>
            ))}
            <p className="caption muted m-0">
              Target batch: {record.target_batch_id ?? "Not recorded"}
            </p>
            {record.command_id ? (
              <CommandEvidence
                trace={{
                  command: record.command ?? null,
                  events: record.events ?? [],
                  node_orders: record.node_orders ?? [],
                  fills: record.fills ?? [],
                }}
              />
            ) : null}
          </Disclosure>
        ))}
      </Loadable>
    </SectionCard>
  );
}
