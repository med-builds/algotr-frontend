import type { ColDef } from "ag-grid-community";
import type { components } from "../../api/schema";
import {
  moneyCell,
  numClass,
  percentCell,
  quantityCell,
  signedMoneyCell,
  signedPercentCell,
  toneClass,
} from "../cells";

type Position = components["schemas"]["Position"];

export interface Row extends Position {
  price: number;
  value: number;
  weight: number;
  gain_pct: number | null;
}

export function positionRows(
  positions: Position[],
  equity: number,
  quotes: Record<string, { bid_price: number; ask_price: number }>,
): Row[] {
  return positions
    .filter((position) => Math.abs(position.market_value) >= 0.01)
    .map((position) => {
      const quote = quotes[position.symbol] ?? quotes[position.symbol.replace(/USD$/, "/USD")];
      const live =
        quote && quote.bid_price > 0 && quote.ask_price > 0
          ? (quote.bid_price + quote.ask_price) / 2
          : null;
      const price = live ?? position.current_price;
      const value = position.qty * price;
      const cost = position.qty * position.avg_entry_price;
      return {
        ...position,
        price,
        value,
        unrealized_pl: value - cost,
        weight: equity ? value / equity : 0,
        gain_pct: cost ? (value - cost) / cost : null,
      };
    })
    .sort((a, b) => b.value - a.value);
}

export const POSITION_COLUMNS: ColDef<Row>[] = [
  { field: "symbol", headerName: "Symbol", pinned: "left", minWidth: 90 },
  {
    field: "qty",
    headerName: "Qty",
    valueFormatter: quantityCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "avg_entry_price",
    headerName: "Avg cost",
    valueFormatter: moneyCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "price",
    headerName: "Price",
    valueFormatter: moneyCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "value",
    headerName: "Value",
    valueFormatter: moneyCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "unrealized_pl",
    headerName: "P&L",
    valueFormatter: signedMoneyCell,
    cellClass: toneClass,
    type: "rightAligned",
  },
  {
    field: "gain_pct",
    headerName: "P&L %",
    valueFormatter: signedPercentCell,
    cellClass: toneClass,
    type: "rightAligned",
  },
  {
    field: "weight",
    headerName: "Weight",
    valueFormatter: percentCell,
    cellClass: numClass,
    type: "rightAligned",
  },
];
