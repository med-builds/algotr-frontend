import { describe, expect, it } from "vitest";
import { type CheckState, observed, summarizeReadiness } from "./readinessModel";

const check = (state: CheckState) => ({ label: state, state, detail: "", to: "/system" });

describe("Observed readiness", () => {
  it("never treats empty or unavailable data as a clear check", () => {
    expect(observed({ data: undefined, isError: false })).toBeUndefined();
    expect(observed({ data: [], isError: true })).toBeUndefined();
    expect(observed({ data: [], isError: false })).toEqual([]);
    expect(summarizeReadiness([])).toBe("unknown");
    expect(summarizeReadiness([check("clear"), check("unknown")])).toBe("unknown");
  });
  it("retains known issues when additional evidence is missing", () => {
    expect(summarizeReadiness([check("issue"), check("unknown")])).toBe("issue");
    expect(summarizeReadiness([check("review"), check("clear")])).toBe("review");
    expect(summarizeReadiness([check("clear"), check("clear")])).toBe("clear");
  });
});
