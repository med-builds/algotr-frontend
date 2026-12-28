import { render, screen } from "@testing-library/react";
import { Chart, chartSymbol } from "./Chart";

vi.mock("./ChartRenderer", () => ({
  default: ({ label }: { label: string }) => <div role="img" aria-label={label} />,
}));

describe("deferred chart", () => {
  it("loads inside its own accessible suspense boundary", async () => {
    render(<Chart label="Historical price" option={{}} height={160} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading chart");
    expect(await screen.findByRole("img", { name: "Historical price" })).toBeInTheDocument();
  });
  it("only permits explicit instrument symbols on series events", () => {
    expect(chartSymbol({ componentType: "series", data: { symbol: "SPUS" } })).toBe("SPUS");
    expect(chartSymbol({ componentType: "series", name: "Technology" })).toBeUndefined();
    expect(chartSymbol({ componentType: "legend", data: { symbol: "SPUS" } })).toBeUndefined();
    expect(chartSymbol({ componentType: "series", data: { symbol: 5 } })).toBeUndefined();
    expect(chartSymbol(null)).toBeUndefined();
  });
});
