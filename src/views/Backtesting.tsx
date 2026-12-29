import {
  Button,
  Callout,
  FormGroup,
  HTMLSelect,
  Icon,
  NumericInput,
  Switch,
} from "@blueprintjs/core";
import { useQueryClient } from "@tanstack/react-query";
import type { ColDef } from "ag-grid-community";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { api, detail } from "../api/client";
import { useBacktestRunQuery } from "../api/queries";
import type { components } from "../api/schema";
import { Chart } from "../components/Chart";
import { ChartCard } from "../components/ChartCard";
import { numClass, percentCell, signedPercentCell, timeCell, toneClass } from "../components/cells";
import { Disclosure } from "../components/Disclosure";
import { Figure } from "../components/Figure";
import { Grid } from "../components/Grid";
import { Loadable } from "../components/Loadable";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { StatusBadge } from "../components/StatusBadge";
import { day, percent, signedPercent, time } from "../format";
import { validateBacktestBounds } from "../forms/validation";
import { usePhone } from "../shell/mobile";
import { themePalette } from "../shell/palette";
import { useDark } from "../shell/theme";
import { notifySuccess } from "../toaster";

type Run = components["schemas"]["BacktestRun"];
type Variant = components["schemas"]["Variant"];
type Fold = components["schemas"]["BacktestRun"]["folds"][number];
type BacktestTrade = components["schemas"]["BacktestRun"]["trades"][number];
type Family = "halal-etf-trend" | "btc-trend-200" | "halal-etf-rotation";

interface Choice {
  value: Family;
  label: string;
  momentum: boolean;
  window: [number, number, number];
}

const TREND: Choice = {
  value: "halal-etf-trend",
  label: "Shariah ETF trend",
  momentum: false,
  window: [100, 250, 25],
};
const FAMILIES: Choice[] = [
  TREND,
  { value: "btc-trend-200", label: "Bitcoin trend", momentum: false, window: [100, 250, 25] },
  {
    value: "halal-etf-rotation",
    label: "Shariah ETF dual momentum",
    momentum: true,
    window: [63, 252, 63],
  },
];

const PRESETS: {
  id: string;
  label: string;
  years: number;
  window: [number, number, number];
  top: [number, number];
}[] = [
  { id: "quick", label: "Quick (3 yr)", years: 3, window: [100, 200, 50], top: [1, 2] },
  { id: "standard", label: "Standard (5 yr)", years: 5, window: [100, 250, 25], top: [1, 2] },
  { id: "deep", label: "Deep (8 yr)", years: 8, window: [50, 250, 25], top: [1, 3] },
];

function initialBacktestSetup(search: URLSearchParams) {
  const requestedFamily = search.get("family");
  const family = FAMILIES.some((item) => item.value === requestedFamily)
    ? (requestedFamily as Family)
    : TREND.value;
  const chosen = FAMILIES.find((item) => item.value === family) ?? TREND;
  const preset = PRESETS.find((item) => item.id === search.get("preset")) ?? {
    id: "standard",
    label: "Standard (5 yr)",
    years: 5,
    window: [100, 250, 25] as [number, number, number],
    top: [1, 2] as [number, number],
  };
  return {
    family,
    years: preset.years,
    window: chosen.momentum ? chosen.window : preset.window,
    top: preset.top,
  };
}

export function backtestGate(
  checks: readonly { passed: boolean }[],
): "passed" | "failed" | "unknown" {
  return checks.length === 0
    ? "unknown"
    : checks.every((check) => check.passed)
      ? "passed"
      : "failed";
}

export function variantCount(
  window: [number, number, number],
  top: [number, number] | null,
): number {
  const [start, stop, step] = window;
  const windows = step > 0 && stop >= start ? Math.floor((stop - start) / step) + 1 : 0;
  return top ? windows * Math.max(0, top[1] - top[0] + 1) : windows;
}

function Form() {
  const client = useQueryClient();
  const phone = usePhone();
  const [searchParams] = useSearchParams();
  const [initial] = useState(() => initialBacktestSetup(searchParams));
  const [family, setFamily] = useState<Family>(initial.family);
  const chosen = FAMILIES.find((item) => item.value === family) ?? TREND;
  const [window, setWindow] = useState<[number, number, number]>(initial.window);
  const [top, setTop] = useState<[number, number]>(initial.top);
  const [years, setYears] = useState(initial.years);
  const [event, setEvent] = useState(false);
  const submit = api.useMutation("post", "/systematic/backtests", {
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["get", "/systematic/backtests"] });
      void notifySuccess(`Queued backtest (${count} variant${count === 1 ? "" : "s"})`);
    },
  });
  const pick = (value: Family) => {
    const found = FAMILIES.find((item) => item.value === value);
    setFamily(value);
    if (found) setWindow(found.window);
    setEvent(false);
  };
  const count = variantCount(window, chosen.momentum ? top : null);
  const boundsErrors = validateBacktestBounds({
    years,
    windowFrom: window[0],
    windowTo: window[1],
    windowStep: window[2],
    topFrom: top[0],
    topTo: top[1],
    momentum: "",
  });
  const windowError = boundsErrors.windowFrom ?? boundsErrors.windowTo ?? boundsErrors.windowStep;
  const topError = chosen.momentum ? (boundsErrors.topFrom ?? boundsErrors.topTo) : undefined;
  const validationError =
    boundsErrors.years ??
    windowError ??
    topError ??
    (count === 0 ? "Adjust sweep bounds so at least one variant runs." : null);
  const set = (index: number) => (value: number) =>
    setWindow(
      (current) =>
        current.map((item, at) =>
          at === index ? (Number.isFinite(value) ? value : item) : item,
        ) as [number, number, number],
    );

  return (
    <SectionCard
      title="Backtest setup"
      info="Persisted parameter sweep — every variant counts toward the deflated Sharpe trial count across all strategies."
      badge={<StatusBadge kind="dataNature" value="simulated" compact />}
      actions={
        <div className="m3-quick-chips">
          {PRESETS.map((preset) => {
            const presetWindow = chosen.momentum ? chosen.window : preset.window;
            const isPresetActive =
              years === preset.years &&
              window[0] === presetWindow[0] &&
              window[1] === presetWindow[1] &&
              window[2] === presetWindow[2] &&
              (!chosen.momentum || (top[0] === preset.top[0] && top[1] === preset.top[1]));
            return (
              <Button
                key={preset.id}
                small
                outlined
                active={isPresetActive}
                onClick={() => {
                  setYears(preset.years);
                  setWindow(presetWindow);
                  setTop(preset.top);
                }}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>
      }
    >
      {(searchParams.has("family") || searchParams.has("preset")) && (
        <Callout compact intent="primary" icon="info-sign">
          Workflow settings are prefilled for review. No backtest runs until you submit it.
        </Callout>
      )}
      <div className="form-row form-row-top">
        <FormGroup label="Rule" labelFor="bt-family" className="m-0">
          <HTMLSelect
            id="bt-family"
            value={family}
            onChange={(e) => pick(e.currentTarget.value as Family)}
            options={FAMILIES.map(({ value, label }) => ({ value, label }))}
          />
        </FormGroup>
      </div>
      <p className="muted m-0">
        {years} years · {window[0]}–{window[1]} day lookbacks · {count} variants
        {event ? " · Nautilus diagnostic" : ""}
      </p>
      <Disclosure title="Advanced sweep parameters">
        <div className="form-row form-row-top">
          <FormGroup
            label="Years"
            labelFor="bt-years"
            helperText={boundsErrors.years ?? "2–8 years"}
            intent={boundsErrors.years ? "danger" : "none"}
            className="m-0"
          >
            <NumericInput
              id="bt-years"
              min={2}
              max={8}
              value={years}
              intent={boundsErrors.years ? "danger" : "none"}
              aria-invalid={Boolean(boundsErrors.years)}
              onValueChange={(value) => Number.isFinite(value) && setYears(value)}
              className="field-xs"
            />
          </FormGroup>
          <FormGroup
            label="Window (days)"
            helperText={windowError ?? "10–252 days"}
            intent={windowError ? "danger" : "none"}
            className="m-0"
          >
            <div className="inline-actions">
              <div className="m3-quick-field">
                <label htmlFor="bt-win-from" className="m3-sublabel">
                  From
                </label>
                <NumericInput
                  id="bt-win-from"
                  min={10}
                  max={252}
                  value={window[0]}
                  intent={boundsErrors.windowFrom ? "danger" : "none"}
                  aria-invalid={Boolean(boundsErrors.windowFrom)}
                  onValueChange={set(0)}
                  className="field-xs"
                />
              </div>
              <div className="m3-quick-field">
                <label htmlFor="bt-win-to" className="m3-sublabel">
                  To
                </label>
                <NumericInput
                  id="bt-win-to"
                  min={10}
                  max={252}
                  value={window[1]}
                  intent={boundsErrors.windowTo ? "danger" : "none"}
                  aria-invalid={Boolean(boundsErrors.windowTo)}
                  onValueChange={set(1)}
                  className="field-xs"
                />
              </div>
              <div className="m3-quick-field">
                <label htmlFor="bt-win-step" className="m3-sublabel">
                  Step
                </label>
                <NumericInput
                  id="bt-win-step"
                  min={1}
                  value={window[2]}
                  intent={boundsErrors.windowStep ? "danger" : "none"}
                  aria-invalid={Boolean(boundsErrors.windowStep)}
                  onValueChange={set(2)}
                  className="field-xs"
                />
              </div>
            </div>
          </FormGroup>
          {chosen.momentum ? (
            <FormGroup
              label="Funds held"
              helperText={topError ?? "1–3 funds"}
              intent={topError ? "danger" : "none"}
              className="m-0"
            >
              <div className="inline-actions">
                <div className="m3-quick-field">
                  <label htmlFor="bt-top-from" className="m3-sublabel">
                    Min
                  </label>
                  <NumericInput
                    id="bt-top-from"
                    min={1}
                    max={3}
                    value={top[0]}
                    intent={boundsErrors.topFrom ? "danger" : "none"}
                    aria-invalid={Boolean(boundsErrors.topFrom)}
                    onValueChange={(v) => Number.isFinite(v) && setTop([v, top[1]])}
                    className="field-xs"
                  />
                </div>
                <div className="m3-quick-field">
                  <label htmlFor="bt-top-to" className="m3-sublabel">
                    Max
                  </label>
                  <NumericInput
                    id="bt-top-to"
                    min={1}
                    max={3}
                    value={top[1]}
                    intent={boundsErrors.topTo ? "danger" : "none"}
                    aria-invalid={Boolean(boundsErrors.topTo)}
                    onValueChange={(v) => Number.isFinite(v) && setTop([top[0], v])}
                    className="field-xs"
                  />
                </div>
              </div>
            </FormGroup>
          ) : null}
        </div>
        <div>
          <div>
            {!chosen.momentum ? (
              <Switch
                checked={event}
                disabled={phone}
                onChange={() => setEvent(!event)}
                label="Run Nautilus historical diagnostic"
                className="m-0"
              />
            ) : (
              <span className="muted caption">
                Every variant counts toward the deflated Sharpe trial count across all strategies.
              </span>
            )}
          </div>
        </div>
      </Disclosure>
      <div className="panel-head">
        <span className="muted caption">Research only; variants do not place orders.</span>
        {!phone ? (
          <Button
            intent="primary"
            icon="play"
            disabled={Boolean(validationError)}
            loading={submit.isPending}
            onClick={() =>
              submit.mutate({
                body: {
                  family,
                  years,
                  window: { start: window[0], stop: window[1], step: window[2] },
                  top_n: chosen.momentum ? { start: top[0], stop: top[1], step: 1 } : null,
                  event,
                },
              })
            }
          >
            Run {count} variant{count === 1 ? "" : "s"}
          </Button>
        ) : (
          <span className="muted caption">Desktop required to submit sweeps</span>
        )}
      </div>
      {validationError ? (
        <Callout intent="warning" compact role="alert">
          {validationError}
        </Callout>
      ) : null}
      {submit.error ? <Callout intent="danger">{detail(submit.error)}</Callout> : null}
    </SectionCard>
  );
}

const RUNS: ColDef<Run>[] = [
  {
    field: "created",
    headerName: "Submitted",
    valueFormatter: timeCell,
    cellClass: numClass,
    sort: "desc",
  },
  { headerName: "Rule", valueGetter: (p) => p.data?.request.family },
  {
    headerName: "Span",
    valueGetter: (p) =>
      p.data?.start ? `${p.data.start} to ${p.data.end}` : `${p.data?.request.years} years`,
  },
  {
    headerName: "Variants",
    valueGetter: (p) => p.data?.variants.length || "",
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "status",
    headerName: "Status",
    cellRenderer: (p: { value?: string }) => {
      const s = String(p.value ?? "queued");
      if (s === "complete")
        return <StatusBadge kind="risk" value="normal" label="Complete" compact />;
      if (s === "failed")
        return <StatusBadge kind="risk" value="critical" label="Failed" compact />;
      return <StatusBadge kind="decision" value="submitted" label={s} compact />;
    },
  },
  {
    headerName: "Best Sharpe",
    valueGetter: (p) => p.data?.variants.find((v) => v.label === p.data?.best)?.sharpe ?? null,
    valueFormatter: (p) => (p.value == null ? "—" : p.value.toFixed(2)),
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    headerName: "Best drawdown",
    valueGetter: (p) =>
      p.data?.variants.find((v) => v.label === p.data?.best)?.max_drawdown ?? null,
    valueFormatter: percentCell,
    cellClass: numClass,
    type: "rightAligned",
  },
];

const VARIANTS: ColDef<Variant>[] = [
  { field: "label", headerName: "Variant" },
  {
    field: "sharpe",
    headerName: "Sharpe",
    valueFormatter: (p) => p.value.toFixed(2),
    cellClass: numClass,
    sort: "desc",
    type: "rightAligned",
  },
  {
    field: "cagr",
    headerName: "CAGR",
    valueFormatter: percentCell,
    cellClass: toneClass,
    type: "rightAligned",
  },
  {
    field: "max_drawdown",
    headerName: "Max drawdown",
    valueFormatter: percentCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  {
    field: "deflated_sharpe",
    headerName: "Deflated Sharpe",
    valueFormatter: percentCell,
    cellClass: numClass,
    type: "rightAligned",
  },
  { field: "checks_passed", headerName: "Checks", valueFormatter: (p) => `${p.value} of 5` },
];

function Result({
  run,
  onRefresh,
  refreshing,
}: {
  run: Run;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const dark = useDark();
  const colors = themePalette(dark);

  const foldCols = useMemo<ColDef<Fold>[]>(
    () => [
      {
        headerName: "Fold",
        valueGetter: (p) => (p.data ? `${p.data.start} to ${p.data.end}` : ""),
        cellClass: numClass,
        minWidth: 180,
      },
      {
        field: "sharpe",
        headerName: "Sharpe",
        valueFormatter: (p) => (p.value == null ? "—" : Number(p.value).toFixed(2)),
        cellClass: numClass,
        type: "rightAligned",
      },
      {
        field: "cagr",
        headerName: "CAGR",
        valueFormatter: percentCell,
        cellClass: numClass,
        type: "rightAligned",
      },
      {
        field: "max_drawdown",
        headerName: "Drawdown",
        valueFormatter: percentCell,
        cellClass: numClass,
        type: "rightAligned",
      },
      {
        field: "win_rate",
        headerName: "Days up",
        valueFormatter: (p) => percent(p.value, 0),
        cellClass: numClass,
        type: "rightAligned",
      },
      {
        field: "passed",
        headerName: "Result",
        width: 110,
        cellRenderer: (p: { value?: boolean }) => (
          <StatusBadge
            kind="risk"
            value={p.value ? "normal" : "critical"}
            label={p.value ? "Profit" : "Loss"}
            compact
          />
        ),
      },
    ],
    [],
  );

  const tradeCols = useMemo<ColDef<BacktestTrade>[]>(
    () => [
      { field: "entry", headerName: "Entry", cellClass: numClass, width: 120 },
      { field: "exit", headerName: "Exit", cellClass: numClass, width: 120 },
      { field: "days", headerName: "Days", cellClass: numClass, type: "rightAligned", width: 90 },
      {
        field: "result",
        headerName: "Result",
        valueFormatter: signedPercentCell,
        cellClass: toneClass,
        type: "rightAligned",
      },
    ],
    [],
  );

  const recentTrades = useMemo(() => [...run.trades].reverse().slice(0, 40), [run.trades]);

  if (run.status !== "complete") {
    return (
      <Callout intent={run.status === "failed" ? "danger" : "none"}>
        <div className="panel-head">
          <span>{run.status === "failed" ? run.detail : `Status: ${run.status}`}</span>
          <Button small minimal icon="refresh" loading={refreshing} onClick={onRefresh}>
            Refresh run
          </Button>
        </div>
      </Callout>
    );
  }

  const heat = run.heatmap;
  const heatValues =
    heat?.sharpe.flat().filter((v): v is number => typeof v === "number" && Number.isFinite(v)) ??
    [];
  const best = run.variants.find((variant) => variant.label === run.best);
  const gate = backtestGate(run.checks);
  const passed = gate === "passed";

  return (
    <div className="stack">
      <SectionCard
        title="Research checks"
        badge={
          <StatusBadge
            kind="risk"
            value={run.checks.length === 0 ? "unknown" : passed ? "normal" : "critical"}
            label={
              run.checks.length === 0
                ? "Unverified"
                : passed
                  ? "All recorded checks passed"
                  : "Checks failed"
            }
            compact
          />
        }
      >
        <div className="stack-xs">
          {run.checks.map((check) => (
            <div key={check.name} className="inline-actions">
              <Icon
                icon={check.passed ? "tick" : "cross"}
                size={14}
                className={check.passed ? "status-icon-gain" : "status-icon-loss"}
              />
              <span>{check.name}</span>
            </div>
          ))}
          {!passed ? (
            <p className="muted m-0">
              {run.checks.length === 0
                ? "No checks recorded."
                : "The best variant does not pass every check."}
            </p>
          ) : null}
        </div>
        <p className="muted m-0">These results are historical research, not a trading approval.</p>
      </SectionCard>
      <section className="panel strip" aria-label="Best historical variant metrics">
        <Figure label="Best variant" value={run.best ?? "Not reported"} />
        <Figure label="Sharpe" value={best?.sharpe.toFixed(2) ?? "—"} />
        <Figure label="CAGR" value={percent(best?.cagr)} />
        <Figure label="Max drawdown" value={percent(best?.max_drawdown)} />
        <Figure label="Trials counted" value={run.trials ?? "—"} />
      </section>
      <ChartCard
        title="Growth against buy and hold"
        subtitle={run.start && run.end ? `${run.start} to ${run.end}` : undefined}
        dataNature="historical"
        asOf={run.end ?? undefined}
        controls={
          <div className="inline-actions">
            <Button small minimal icon="refresh" loading={refreshing} onClick={onRefresh}>
              Refresh
            </Button>
          </div>
        }
      >
        {run.growth.length ? (
          <Chart
            label="Growth of the best variant against buy and hold"
            height={240}
            option={{
              tooltip: { trigger: "axis" },
              legend: { top: 0, right: 0 },
              grid: { left: 8, right: 16, top: 28, bottom: 8, containLabel: true },
              xAxis: { type: "time" },
              yAxis: { type: "value", scale: true, name: "Equity ($)" },
              series: [
                {
                  type: "line",
                  name: "Variant",
                  symbol: "none",
                  color: colors.accent,
                  data: run.growth.map((p) => [p.time, p.strategy]),
                },
                {
                  type: "line",
                  name: "Buy and hold",
                  symbol: "none",
                  color: colors.muted,
                  data: run.growth.map((p) => [p.time, p.benchmark]),
                },
              ],
            }}
          />
        ) : (
          <p className="muted m-0">No historical growth series reported.</p>
        )}
      </ChartCard>

      <Disclosure title="Parameter variants and sensitivity">
        <div className="grid-2-wide">
          <SectionCard
            title="Variants"
            badge={<StatusBadge kind="dataNature" value="historical" compact />}
          >
            <Grid
              rows={run.variants}
              columns={VARIANTS}
              rowId={(row) => row.label}
              height={300}
              dark={dark}
              ariaLabel="Backtest parameter variants"
            />
          </SectionCard>

          <ChartCard
            title="Sharpe by parameters"
            info="Parameter sweep surface across lookback window and holdings count."
            dataNature="historical"
            asOf={run.end ?? undefined}
          >
            {heat && heatValues.length ? (
              <Chart
                kind="heatmap"
                label="Sharpe ratio by window and funds held"
                height={Math.max(140, 60 + heat.tops.length * 40)}
                option={{
                  tooltip: {
                    formatter: (p: unknown) => {
                      const v = (p as { value: [number, number, number] }).value;
                      return `${heat.windows[v[0]]} days, top ${heat.tops[v[1]]}: ${v[2]?.toFixed(2)}`;
                    },
                  },
                  grid: { left: 8, right: 16, top: 8, bottom: 48, containLabel: true },
                  xAxis: { type: "category", data: heat.windows.map(String), name: "Window" },
                  yAxis: { type: "category", data: heat.tops.map((top) => `top ${top}`) },
                  visualMap: {
                    min: Math.min(...heatValues),
                    max: Math.max(...heatValues),
                    orient: "horizontal",
                    left: "center",
                    bottom: 0,
                    itemHeight: 120,
                    inRange: { color: [colors.surfaceHigh, colors.accent] },
                    textStyle: { color: colors.muted },
                  },
                  series: [
                    {
                      type: "heatmap",
                      label: {
                        show: true,
                        formatter: (p: unknown) =>
                          (p as { value: number[] }).value[2]?.toFixed(2) ?? "",
                      },
                      data: heat.sharpe.flatMap((row, y) =>
                        row.flatMap((value, x) =>
                          typeof value === "number" && Number.isFinite(value)
                            ? [[x, y, value]]
                            : [],
                        ),
                      ),
                    },
                  ],
                }}
              />
            ) : (
              <p className="muted m-0">No parameter heatmap available for this rule family.</p>
            )}
          </ChartCard>
        </div>
      </Disclosure>
      <Disclosure title="Walk-forward testing and bias controls">
        <div className="grid-2">
          <SectionCard
            title="Walk-forward folds of the best"
            badge={<StatusBadge kind="dataNature" value="historical" compact />}
          >
            <Grid
              rows={run.folds}
              columns={foldCols}
              rowId={(row) => row.start}
              dark={dark}
              ariaLabel="Walk-forward folds"
            />
          </SectionCard>

          <SectionCard title="Bias controls">
            {run.bias.map((item) => (
              <div key={item.name} className="inline-actions">
                <Icon
                  icon={item.applied ? "tick" : item.applied === false ? "cross" : "minus"}
                  size={14}
                  className={
                    item.applied
                      ? "status-icon-gain"
                      : item.applied === false
                        ? "status-icon-loss"
                        : "status-icon-muted"
                  }
                />
                <span>
                  <strong>{item.name}</strong> <span className="muted">· {item.detail}</span>
                </span>
              </div>
            ))}
            {run.event ? (
              <p className="num m-0">
                Nautilus: CAGR {percent(run.event.event.cagr)} against{" "}
                {percent(run.event.vector.cagr)} vectorised, gap {signedPercent(run.event.cagr_gap)}{" "}
                a year
              </p>
            ) : null}
          </SectionCard>
        </div>
      </Disclosure>
      <Disclosure title="Historical trades">
        <SectionCard
          title={`Trades of the best, ${run.trades.length}`}
          badge={<StatusBadge kind="dataNature" value="historical" compact />}
        >
          <Grid
            rows={recentTrades}
            columns={tradeCols}
            rowId={(row) => `${row.entry}-${row.exit}`}
            dark={dark}
            ariaLabel="Backtest trades of the best variant"
          />
        </SectionCard>
      </Disclosure>
    </div>
  );
}

export function Backtesting() {
  const dark = useDark();
  const phone = usePhone();
  const runs = api.useQuery("get", "/systematic/backtests", undefined, {
    refetchInterval: (query) =>
      (query.state.data ?? []).some((run) => run.status === "queued" || run.status === "running")
        ? 2_000
        : false,
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const all = runs.isError
    ? []
    : [...(runs.data ?? [])].sort((a, b) => b.created.localeCompare(a.created));
  const selectedId = (all.find((run) => run.id === chosen) ?? all[0])?.id ?? "";
  const runDetail = useBacktestRunQuery(selectedId, Boolean(selectedId));
  const current = runDetail.isError ? undefined : runDetail.data;

  return (
    <div className="stack">
      <PageHeader
        title="Backtesting"
        glossaryKey="Backtesting"
        info="Parameter sweeps, deflated Sharpe ratios, walk-forward folds, and optional Nautilus event-driven verification."
        badges={
          <>
            <StatusBadge kind="dataNature" value="historical" label="Historical sweeps" compact />
            <StatusBadge kind="dataNature" value="simulated" label="Walk-forward" compact />
          </>
        }
      />
      {phone ? (
        <Callout intent="primary" icon="mobile-phone" compact>
          Mobile view is monitoring-first. Submitting new backtest sweeps requires a desktop
          viewport.
        </Callout>
      ) : null}
      {!phone ? (
        <Disclosure title="New backtest">
          <Form />
        </Disclosure>
      ) : null}
      <SectionCard
        title="Backtest runs"
        badge={<StatusBadge kind="dataNature" value="historical" compact />}
      >
        <Loadable
          query={runs}
          isEmpty={all.length === 0}
          empty="No backtests yet"
          emptyIcon="history"
        >
          <FormGroup className="m-0" label="Review a run" labelFor="backtest-run">
            <HTMLSelect
              id="backtest-run"
              fill
              value={selectedId}
              onChange={(event) => setChosen(event.currentTarget.value)}
              options={all.map((run) => ({
                value: run.id,
                label: `${FAMILIES.find((family) => family.value === run.request.family)?.label ?? run.request.family} · ${day(run.created)} ${time(run.created)} · ${run.status}`,
              }))}
            />
          </FormGroup>
          <Disclosure title={`Run history (${all.length})`}>
            <Grid
              rows={all}
              columns={RUNS}
              rowId={(row) => row.id}
              onRow={(row) => setChosen(row.id)}
              empty="No backtests yet"
              dark={dark}
              ariaLabel="Backtest runs"
            />
          </Disclosure>
        </Loadable>
      </SectionCard>
      {selectedId ? (
        <Loadable query={runDetail} isEmpty={!current} empty="No run details available">
          {current ? (
            <Result
              run={current}
              onRefresh={() => void runDetail.refetch()}
              refreshing={runDetail.isFetching}
            />
          ) : null}
        </Loadable>
      ) : null}
    </div>
  );
}
