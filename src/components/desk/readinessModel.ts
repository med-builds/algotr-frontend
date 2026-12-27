export type CheckState = "clear" | "review" | "issue" | "unknown";

export interface ReadinessCheck {
  label: string;
  state: CheckState;
  detail: string;
  to: string;
}

export function summarizeReadiness(checks: readonly ReadinessCheck[]): CheckState {
  if (checks.some((check) => check.state === "issue")) return "issue";
  if (!checks.length || checks.some((check) => check.state === "unknown")) return "unknown";
  if (checks.some((check) => check.state === "review")) return "review";
  return "clear";
}

export function observed<T>(query: { data: T | undefined; isError: boolean }): T | undefined {
  return query.isError ? undefined : query.data;
}
