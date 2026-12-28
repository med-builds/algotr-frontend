import { useAccountQuery } from "../api/queries";
import type { components } from "../api/schema";

export type Env = "paper" | "live" | "unknown";

export function accountEnvironment(
  account?: Pick<components["schemas"]["Account"], "paper" | "paper_verified">,
  isError = false,
): Env {
  if (!account || isError) return "unknown";
  if (!account.paper) return "live";
  return account.paper_verified === true ? "paper" : "unknown";
}

export function useEnv(): Env {
  const account = useAccountQuery();
  return accountEnvironment(account.data, account.isError);
}
