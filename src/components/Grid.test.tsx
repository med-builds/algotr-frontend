import { act, render, waitFor } from "@testing-library/react";
import type { GridApi } from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { describe, expect, it } from "vitest";
import { darkGrid } from "./Grid";

type Row = { symbol: string; amount: number };

describe("shared grid modules", () => {
  it("retains sorting, floating filters, row selection and CSV export", async () => {
    let api: GridApi<Row> | undefined;
    const { container } = render(
      <AgGridReact<Row>
        theme={darkGrid}
        rowData={[
          { symbol: "B", amount: 12 },
          { symbol: "A", amount: 4 },
        ]}
        columnDefs={[
          { field: "symbol", filter: true, floatingFilter: true },
          { field: "amount", filter: true, floatingFilter: true, sort: "asc" },
        ]}
        rowSelection={{ mode: "multiRow" }}
        onGridReady={(event) => {
          api = event.api;
        }}
        domLayout="autoHeight"
      />,
    );
    await waitFor(() => expect(api).toBeDefined());
    await waitFor(() => expect(api?.getDataAsCsv()).toContain('"A","4"'));
    const csv = api?.getDataAsCsv() ?? "";
    expect(csv.indexOf('"A","4"')).toBeLessThan(csv.indexOf('"B","12"'));
    expect(container.querySelector(".ag-floating-filter")).not.toBeNull();
    act(() => api?.selectAll());
    expect(api?.getSelectedRows()).toHaveLength(2);
    act(() =>
      api?.setFilterModel({ amount: { filterType: "number", type: "greaterThan", filter: 5 } }),
    );
    await waitFor(() => {
      const filtered = api?.getDataAsCsv() ?? "";
      expect(filtered).toContain('"B","12"');
      expect(filtered).not.toContain('"A","4"');
    });
  });
});
