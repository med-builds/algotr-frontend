import { Link } from "react-router";
import { useReadinessQuery } from "../../api/queries";
import type { components } from "../../api/schema";
import { time } from "../../format";
import { Loadable } from "../Loadable";
import { SectionCard } from "../SectionCard";
import { StatusBadge } from "../StatusBadge";

type State = components["schemas"]["ReadinessCheck"]["state"];

const labels: Record<State, string> = {
  clear: "No reported issue",
  blocked: "Blocked",
  degraded: "Degraded",
  unknown: "Not verified",
};

function Badge({ state }: { state: State }) {
  return (
    <StatusBadge
      kind="risk"
      value={
        state === "blocked"
          ? "critical"
          : state === "degraded"
            ? "warn"
            : state === "clear"
              ? "normal"
              : "unknown"
      }
      label={labels[state]}
      compact
    />
  );
}

export function Readiness({ detailed = false }: { detailed?: boolean }) {
  const query = useReadinessQuery();
  const evidence = query.isError ? undefined : query.data;
  return (
    <SectionCard
      id="readiness-summary"
      title="Operational readiness"
      badge={<Badge state={evidence?.state ?? "unknown"} />}
      actions={!detailed ? <Link to="/system">Diagnostics</Link> : undefined}
    >
      <Loadable
        query={query}
        isUnavailable={!evidence || !Array.isArray(evidence.checks)}
        unavailable="Readiness evidence unavailable."
      >
        {evidence && Array.isArray(evidence.checks) ? (
          <>
            {evidence.reasons.length > 0 ? (
              <ul className="m-0 pl-4">
                {evidence.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            ) : null}
            <div className="readiness-checks">
              {evidence.checks.map((check) => (
                <div key={check.name} className="readiness-check">
                  <span className="grow">
                    <strong>{check.name}</strong>
                    {detailed ? (
                      <span className="caption muted readiness-detail">{check.detail}</span>
                    ) : null}
                  </span>
                  <Badge state={check.state} />
                </div>
              ))}
            </div>
            <p className="caption muted m-0">
              Checked {time(evidence.checked_at)}. Order authorization is not verified by this
              summary.
            </p>
          </>
        ) : null}
      </Loadable>
    </SectionCard>
  );
}
