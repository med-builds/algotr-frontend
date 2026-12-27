import { Button } from "@blueprintjs/core";
import { Link } from "react-router";
import { useAutomationQuery } from "../../api/queries";
import { day, time } from "../../format";
import { emit } from "../../shell/commands";
import { usePhone } from "../../shell/mobile";
import { Figure } from "../Figure";
import { SectionCard } from "../SectionCard";
import { StatusBadge } from "../StatusBadge";
import { observed } from "./readinessModel";

export function AutopilotOverview() {
  const query = useAutomationQuery();
  const data = observed(query);
  const phone = usePhone();
  const mode = data?.config?.mode;
  const halted = Boolean(data?.halted);
  const automatic = data?.config?.automatic;
  const restricted = Boolean(data?.kill_state && data.kill_state !== "normal");
  const label = halted
    ? "Halted"
    : !mode || !data?.kill_state || automatic == null
      ? "Not verified"
      : restricted
        ? "Restricted"
        : mode === "off"
          ? "Manual only"
          : !automatic
            ? "Scheduling off"
            : mode === "paper"
              ? "Paper configured"
              : "Dry run";
  const latest = data?.runs?.reduce<NonNullable<typeof data>["runs"][number] | undefined>(
    (last, item) => (!last || item.time > last.time ? item : last),
    undefined,
  );
  return (
    <SectionCard
      id="autopilot-overview"
      title="Autopilot"
      badge={
        <StatusBadge
          kind={halted || restricted ? "risk" : "mode"}
          value={halted ? "halted" : restricted ? "warn" : (mode ?? "unknown")}
          label={label}
          compact
        />
      }
      actions={
        <div className="inline-actions">
          {!phone ? (
            <Link to="/automation">Manage automation</Link>
          ) : (
            <Link to="/system">System health</Link>
          )}
          {!halted ? (
            <Button small outlined intent="danger" icon="stop" onClick={() => emit("halt")}>
              Emergency stop
            </Button>
          ) : null}
        </div>
      }
    >
      {data?.halted ? <p className="m-0 loss">{data.halted}</p> : null}
      <div className="strip">
        <Figure
          label="Next scheduled run"
          value={
            !data
              ? "—"
              : automatic == null || !mode
                ? "Not reported"
                : !automatic || mode === "off" || halted
                  ? "Not scheduled"
                  : data.next_run
                    ? `${day(data.next_run)} · ${time(data.next_run)}`
                    : "Not reported"
          }
        />
        <Figure
          label="Last recorded run"
          value={latest ? day(latest.time) : "—"}
          note={latest?.status}
        />
        <Figure
          label="Drawdown"
          value={data?.book?.drawdown != null ? `${(data.book.drawdown * 100).toFixed(2)}%` : "—"}
        />
      </div>
      {query.isError ? (
        <p className="caption muted m-0">
          Automation status unavailable. No current mode verified.
        </p>
      ) : null}
    </SectionCard>
  );
}
