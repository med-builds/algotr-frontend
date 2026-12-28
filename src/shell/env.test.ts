import { describe, expect, it } from "vitest";
import { accountEnvironment } from "./env";

describe("account environment", () => {
  it("only labels a broker-confirmed paper account as paper", () => {
    expect(accountEnvironment({ paper: true, paper_verified: true })).toBe("paper");
    expect(accountEnvironment({ paper: true, paper_verified: false })).toBe("unknown");
    expect(accountEnvironment({ paper: false, paper_verified: false })).toBe("live");
    expect(accountEnvironment()).toBe("unknown");
    expect(accountEnvironment({ paper: true, paper_verified: true }, true)).toBe("unknown");
  });
});
