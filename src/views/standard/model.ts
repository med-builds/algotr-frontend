import type { components } from "../../api/schema";
import { accountEnvironment } from "../../shell/env";

type Schema = components["schemas"];
export type Account = Schema["Account"];
export type Automation = Schema["AutomationStatus"];
export type Config = Schema["AutomationConfig"];
export type Readiness = Schema["Readiness"];
export type Decision = Schema["TradeDecision"];

export function observed<T>(query: {
  data?: T;
  isError: boolean;
  dataUpdatedAt: number;
}): T | undefined {
  // Do not display a previously successful response as current after a failed poll
  // or after an extended offline/background period.
  return query.isError || Date.now() - query.dataUpdatedAt > 120_000 ? undefined : query.data;
}

export function currency(value: number | null | undefined, code?: string) {
  if (value == null || !Number.isFinite(value) || !code) return "Unavailable";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: code }).format(value);
  } catch {
    return "Unavailable";
  }
}

export const modeLabels: Record<Config["mode"], string> = {
  off: "Off",
  "dry-run": "Preview only",
  paper: "Practice trading",
};

export const checkLabels: Record<string, string> = {
  "Automation mode": "Trading mode",
  "Automation halt": "Emergency stop",
  "Drawdown protection": "Loss protection",
  "Broker restriction": "Broker account restrictions",
  "Cash and long-only account": "Cash account and no short selling",
  "Trading node": "Practice execution connection",
  "Independent breakers": "Independent safety stops",
  "Model drift": "AI model monitoring",
  "Model registry": "Approved model records",
  "Strategy lifecycle": "Strategy approval",
  "Market data": "Market data availability",
  "Shariah evidence": "Shariah screening",
  "Persistent operational evidence": "Stored safety evidence",
  "AI ensemble gate": "AI model eligibility",
  Reconciliation: "Broker and account records",
  "Audit chain": "Decision record integrity",
  "Order authorization": "Individual order checks",
};
export const stateLabels = {
  clear: "Check passed",
  blocked: "Blocked",
  degraded: "Needs attention",
  unknown: "Not verified",
} as const;

export function protectionSummary(readiness?: Readiness) {
  if (!readiness)
    return {
      title: "Checks unavailable",
      description: "We cannot verify the latest safety checks.",
      tone: "warning" as const,
    };
  const failed = readiness.checks.filter(
    (check) =>
      check.state !== "clear" &&
      check.name !== "Order authorization" &&
      check.name !== "Automation mode",
  );
  if (failed.some((check) => check.state === "blocked"))
    return {
      title: "Trading checks blocked",
      description: "One or more protective checks are blocking trading. Review the reasons.",
      tone: "danger" as const,
    };
  if (failed.length || !readiness.checks.length)
    return {
      title: "Checks need attention",
      description:
        "Some checks are incomplete or restricted. Orders still require independent approval.",
      tone: "warning" as const,
    };
  return {
    title: "Individual approval required",
    description: "Available checks passed. This does not authorize any order.",
    tone: "neutral" as const,
  };
}

export function automationSummary(automation?: Automation, account?: Account) {
  if (!automation) return "Status unavailable";
  if (automation.halted) return "Emergency stop active";
  if (automation.config.mode === "off") return "Off";
  if (automation.config.mode === "dry-run") return "Preview only";
  if (accountEnvironment(account) !== "paper") return "Account not verified for practice";
  if (automation.kill_state !== "normal") return "Loss protection active";
  return automation.next_run
    ? "Practice configured · scheduled"
    : "Practice configured · no schedule reported";
}

export function decisionLabel(decision: Pick<Decision, "action" | "authorized">) {
  return decision.action === "authorize" && decision.authorized
    ? "Decision approved"
    : decision.action === "do_nothing"
      ? "No action chosen"
      : "Decision declined";
}

// Every mandatory startup check from the current backend contract must be
// present, not merely absent from the returned list of failures.
export const requiredPracticeChecks = [
  "Automation halt",
  "Drawdown protection",
  "Broker restriction",
  "Cash and long-only account",
  "Trading node",
  "Independent breakers",
  "Model drift",
  "Model registry",
  "Strategy lifecycle",
  "Market data",
  "Shariah evidence",
  "AI ensemble gate",
  "Reconciliation",
  "Audit chain",
] as const;

// Readiness is evidence, not an authorization. The current mode can be off
// during setup, and individual order authorization is intentionally unknown.
export function automationChangeBlock(
  account: Account | undefined,
  automation: Automation | undefined,
  readiness: Readiness | undefined,
  mode: Config["mode"],
): string | undefined {
  if (accountEnvironment(account) !== "paper")
    return "A verified practice account is required to change automation here.";
  if (!automation?.config_revision) return "Current automation settings could not be verified.";
  if (mode === "off") return undefined;
  if (automation.halted)
    return "The emergency stop is active. Review it in Advanced before changing automation.";
  if (mode === "dry-run") return undefined;
  if (account?.trading_blocked || (account?.cash ?? -1) < 0 || automation.kill_state !== "normal")
    return "Account or loss protection restrictions prevent practice trading.";
  if (
    !readiness?.checks.length ||
    !readiness.checks.some((c) => c.name === "Cash and long-only account" && c.state === "clear")
  )
    return "Current safety evidence is unavailable.";
  if (
    readiness.checks.some(
      (c) =>
        c.name !== "Automation mode" && c.name !== "Order authorization" && c.state !== "clear",
    )
  )
    return "Resolve the incomplete or blocked checks in Protection before enabling practice trading.";
  if (
    requiredPracticeChecks.some(
      (name) => !readiness.checks.some((check) => check.name === name && check.state === "clear"),
    )
  ) {
    return "Not all required safety checks are available. Review Protection.";
  }
  return undefined;
}

export function validPercent(value: number, min: number, max: number) {
  return Number.isFinite(value) && value >= min / 100 && value <= max / 100;
}
