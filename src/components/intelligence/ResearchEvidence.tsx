import { Link } from "react-router";
import { api } from "../../api/client";
import type { components } from "../../api/schema";
import { Disclosure } from "../Disclosure";
import { Loadable } from "../Loadable";
import { SectionCard } from "../SectionCard";

type Result = components["schemas"]["BenchmarkGroup"]["results"][number];

function status(value: string) {
  return value.replaceAll("_", " ");
}

export function numericMetrics(metrics: unknown): [string, number][] {
  if (!metrics || typeof metrics !== "object" || Array.isArray(metrics)) return [];
  return Object.entries(metrics).filter(
    (entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]),
  );
}

function ChallengerResult({ row, showMetrics = true }: { row: Result; showMetrics?: boolean }) {
  const metrics =
    row.status === "evaluated" && showMetrics ? numericMetrics(row.latest?.metrics) : [];
  const error = row.latest?.error;
  return (
    <div className="m3-sub-card stack-xs">
      <div className="panel-head">
        <strong>{row.model}</strong>
        <span className="muted">{status(row.status)}</span>
      </div>
      <p className="m-0">{row.description}</p>
      {typeof error === "string" && error ? <p className="muted m-0">{error}</p> : null}
      {metrics.length ? (
        <dl className="stack-xs m-0">
          {metrics.map(([key, value]) => (
            <div key={key} className="panel-head">
              <dt>{status(key)}</dt>
              <dd className="num m-0">
                {value.toLocaleString(undefined, { maximumSignificantDigits: 6 })}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {row.status === "evaluated" && showMetrics && !metrics.length ? (
        <p className="caption muted m-0">No numeric metrics reported.</p>
      ) : null}
    </div>
  );
}

export function ResearchEvidence() {
  const research = api.useQuery("get", "/systematic/research-catalog");
  const challengers = api.useQuery("get", "/systematic/ai-challengers");
  const benchmarks = api.useQuery("get", "/systematic/ai-benchmarks");
  const candidates = Array.isArray(research.data) ? research.data : undefined;
  const models = Array.isArray(challengers.data) ? challengers.data : undefined;
  const groups = Array.isArray(benchmarks.data) ? benchmarks.data : undefined;
  return (
    <div className="stack">
      <SectionCard title="Comparative model benchmarking">
        <p className="muted m-0">Research only. Comparisons do not grant trading eligibility.</p>
        <Loadable
          query={benchmarks}
          isUnavailable={!groups}
          unavailable="Benchmark evidence unavailable."
          isEmpty={groups?.length === 0}
          empty="No recorded comparative benchmarks."
        >
          {groups?.map((group) => (
            <Disclosure
              key={group.comparison_id}
              title={
                group.matched_samples
                  ? "Matched evaluation samples"
                  : "Samples not verified as matched"
              }
            >
              <p className="m-0">
                {group.matched_samples
                  ? "The backend verified identical scored samples. No automatic winner is selected."
                  : "Results cannot be fairly compared or ranked until the scored samples match."}
              </p>
              <p className="caption muted m-0" style={{ overflowWrap: "anywhere" }}>
                Data fingerprint: {group.data_hash}
              </p>
              {group.results.map((row) => (
                <ChallengerResult key={row.model} row={row} showMetrics={group.matched_samples} />
              ))}
              <details>
                <summary>Evaluation configuration</summary>
                <dl className="stack-xs">
                  {Object.entries(group.configuration).map(([key, value]) => (
                    <div key={key}>
                      <dt>{status(key)}</dt>
                      <dd className="m-0" style={{ overflowWrap: "anywhere" }}>
                        {JSON.stringify(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            </Disclosure>
          ))}
        </Loadable>
      </SectionCard>
      <SectionCard title="AI challengers">
        <Loadable
          query={challengers}
          isUnavailable={!models}
          unavailable="Challenger evidence unavailable."
          isEmpty={models?.length === 0}
          empty="No challengers reported."
        >
          {models?.map((row) => (
            <ChallengerResult key={row.model} row={row} />
          ))}
        </Loadable>
      </SectionCard>
      <SectionCard title="Strategy research catalogue">
        <Loadable
          query={research}
          isUnavailable={!candidates}
          unavailable="Research catalogue unavailable."
          isEmpty={candidates?.length === 0}
          empty="No research candidates reported."
        >
          {candidates?.map((candidate) => (
            <Disclosure
              key={candidate.id}
              title={`${candidate.display_name} · ${status(candidate.status)}`}
            >
              <p className="m-0">{candidate.hypothesis}</p>
              <p className="m-0">{candidate.method}</p>
              <strong>Required data</strong>
              <ul className="m-0 pl-4">
                {candidate.required_data.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              {candidate.current_data_gaps.length ? (
                <>
                  <strong>Data blockers</strong>
                  <ul className="m-0 pl-4">
                    {candidate.current_data_gaps.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              <strong>Research references</strong>
              <ul className="m-0 pl-4">
                {candidate.evidence.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p className="muted m-0">{candidate.notes}</p>
              <p className="caption muted m-0">
                {candidate.trading_eligible
                  ? "Catalogue reports eligible; independent gates still apply."
                  : "Not eligible for trading."}
              </p>
            </Disclosure>
          ))}
        </Loadable>
      </SectionCard>
      <SectionCard
        title="Model lifecycle"
        actions={<Link to="/automation">Registry and promotion evidence</Link>}
      >
        <p className="muted m-0">
          The backend evaluates forward shadow performance and promotion gates. Research results
          alone do not promote a model.
        </p>
      </SectionCard>
    </div>
  );
}
