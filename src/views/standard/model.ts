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

type Check = Schema["ReadinessCheck"];
export type ProtectionIssue = Check & { reported: boolean };
const rank: Record<Check["state"], number> = { blocked: 0, degraded: 1, unknown: 2, clear: 3 };

function startupInformation(check: Check) {
  // Mode being off/preview is expected before starting practice. Independent
  // authorization is deliberately unknown until an individual order is checked.
  return (
    (check.name === "Automation mode" &&
      check.state === "blocked" &&
      ["off", "dry-run"].includes(check.detail)) ||
    (check.name === "Order authorization" && check.state === "unknown")
  );
}

export function protectionIssues(readiness: Readiness): ProtectionIssue[] {
  const reported = readiness.checks
    .filter(
      (check) =>
        check.state !== "clear" &&
        check.required_for_practice !== false &&
        !startupInformation(check),
    )
    .map((check) => ({ ...check, reported: true }));
  // A missing check is a UI description of absent evidence, never a backend result.
  const missing = requiredPracticeChecks
    .filter((name) => !readiness.checks.some((check) => check.name === name))
    .map((name) => ({
      name,
      state: "unknown" as const,
      detail: "The latest response did not include this required check.",
      required_for_practice: true,
      reported: false,
    }));
  return [...reported, ...missing].sort((a, b) => rank[a.state] - rank[b.state]);
}

export const protectionGroups = [
  {
    id: "account",
    title: "Your broker account",
    names: ["Broker restriction", "Cash and long-only account"],
    help: "Review your account verification. Ask the account administrator about broker restrictions.",
    to: "/setup",
    action: "Check account",
  },
  {
    id: "safety",
    title: "Trading safeguards",
    names: [
      "Automation halt",
      "Drawdown protection",
      "Independent breakers",
      "Automation mode",
      "Order authorization",
    ],
    help: "Review the automation status. A safety stop cannot be bypassed by changing preferences.",
    to: "/automation",
    action: "Review Autopilot",
  },
  {
    id: "data",
    title: "Market data and Shariah screening",
    names: ["Market data", "Shariah evidence"],
    help: "The service needs current market records and screening evidence. Missing or denied evidence must not be overridden.",
    to: "/compliance",
    action: "Screening details",
  },
  {
    id: "models",
    title: "Strategy and AI checks",
    names: ["Model drift", "Model registry", "Strategy lifecycle", "AI ensemble gate"],
    help: "The service administrator must verify strategy and model evidence. No model is eligible just because it exists.",
    to: "/research",
    action: "Research details",
  },
  {
    id: "service",
    title: "Connection and records",
    names: ["Trading node", "Persistent operational evidence", "Reconciliation", "Audit chain"],
    help: "The service administrator must verify the execution connection and account records.",
    to: "/system",
    action: "System details",
  },
] as const;

export function groupedProtectionIssues(readiness: Readiness) {
  const issues = protectionIssues(readiness);
  const assigned = new Set<string>(protectionGroups.flatMap((group) => [...group.names]));
  return protectionGroups
    .map((group) => ({
      ...group,
      issues: issues.filter(
        (issue) =>
          (group.names as readonly string[]).includes(issue.name) ||
          (group.id === "service" && !assigned.has(issue.name)),
      ),
    }))
    .filter((group) => group.issues.length > 0)
    .sort((a, b) => rank[a.issues[0]?.state ?? "clear"] - rank[b.issues[0]?.state ?? "clear"]);
}

export function protectionSummary(readiness?: Readiness) {
  if (!readiness)
    return {
      title: "Checks unavailable",
      description: "The latest safety checks could not be verified.",
      tone: "warning" as const,
      count: undefined,
    };
  const issues = protectionIssues(readiness);
  if (issues.some((check) => check.state === "blocked"))
    return {
      title: "Practice trading blocked",
      description: "A safety check is blocking practice trading. Review what needs attention.",
      tone: "danger" as const,
      count: issues.length,
    };
  if (issues.length)
    return {
      title: "Checks need attention",
      description: "Some required checks are incomplete or restricted.",
      tone: "warning" as const,
      count: issues.length,
    };
  return {
    title: "Checks reported complete",
    description: "Individual order approval is still required. This is not authorization.",
    tone: "neutral" as const,
    count: 0,
  };
}

type NextAction = {
  title: string;
  description: string;
  label: string;
  to: string;
  kind: "setup" | "review" | "neutral";
};

export function nextHomeAction(
  account: Account | undefined,
  automation: Automation | undefined,
  readiness: Readiness | undefined,
  setupReviewed: boolean,
): NextAction | undefined {
  if (accountEnvironment(account) !== "paper")
    return {
      title: "Check your account",
      description: "Verify the simulated broker connection before changing Autopilot.",
      label: "Review account",
      to: "/setup",
      kind: "setup",
    };
  if (automation?.halted || (automation && automation.kill_state !== "normal"))
    return {
      title: "Review the safety stop",
      description: "Automation protection is active. Review the reason before changing anything.",
      label: "Review protection",
      to: "/risk",
      kind: "review",
    };
  if (!setupReviewed)
    return {
      title: "Finish setting up",
      description: "Check your account, protection and Autopilot in three steps.",
      label: "Review setup",
      to: "/setup",
      kind: "setup",
    };
  if (!automation)
    return {
      title: "Check Autopilot",
      description: "Current automation status is unavailable.",
      label: "Review Autopilot",
      to: "/automation",
      kind: "review",
    };
  if (automation.config.mode === "off")
    return {
      title: "Choose how Autopilot works",
      description: "Keep it off or explore preview mode without sending broker orders.",
      label: "Choose mode",
      to: "/automation",
      kind: "neutral",
    };
  if (automation.config.mode === "paper" && (!readiness || protectionIssues(readiness).length))
    return {
      title: "Review protection",
      description:
        "Practice trading requires complete safety evidence. Check what is missing or restricted.",
      label: "Review checks",
      to: "/risk",
      kind: "review",
    };
  return undefined;
}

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
  if (protectionIssues(readiness).some((check) => check.reported))
    return "Resolve the incomplete or blocked checks in Protection before enabling practice trading.";
  if (protectionIssues(readiness).some((check) => !check.reported)) {
    return "Not all required safety checks are available. Review Protection.";
  }
  return undefined;
}

export function validPercent(value: number, min: number, max: number) {
  return Number.isFinite(value) && value >= min / 100 && value <= max / 100;
}
