# algotr-terminal

The React **Material Design 3** Autonomous Investment Operations Platform for **algotr** — the Shariah-compliant algorithmic trading platform on Alpaca (paper accounts only, long-only, cash-only, no leverage, no derivatives).

The backend lives in a separate repository: **algotr-backend**. This repo is only the terminal. The terminal talks to the API on the same origin (`window.location.origin` — see `src/api/client.ts`), so there is no separate API URL to configure.

## Run it

```bash
pnpm install
pnpm dev      # local dev server (proxies API + /stream to localhost:8000)
pnpm types    # regenerate src/api/schema.d.ts from backend OpenAPI JSON
pnpm check    # Biome lint/format, TypeScript typecheck, and Vitest suite
pnpm build    # production build + Vite manifest into dist/
pnpm check:bundle # initial Overview JavaScript size budget
```

Open `http://localhost:5173/ui/`; the development server also redirects `/` and
`/ui` to this address while preserving query parameters.

D3 is prebundled at development startup for the lazy-loaded Risk knowledge graph.
Vite integration tests use a temporary project and a separate dependency cache,
so running tests cannot replace the development server's optimized modules.

Signals shows each active drift hold's size and inclusive expiry date separately
from current agent retraining status. Rule-based strategies have no model to
retrain; agent challengers must complete 30 shared out-of-sample sessions before
promotion, and retraining never releases a safety hold early. The Attention
Center uses the backend's 24-hour rejection window and displays missing
compliance verdicts with their supplied rationale rather than calling them
failed screens.

## Workspaces

Five primary destinations, with System and Settings kept as secondary diagnostics. Existing routes and keyboard shortcuts remain valid.

| Workspace | Routes | Purpose |
| --- | --- | --- |
| **Overview** | `/` (`/dashboard`) | Autopilot, attention required, account performance, observed readiness; portfolio detail and journal on demand |
| **Portfolio** | `/positions`, `/markets`, `/book` | Holdings, market research and specialist order book |
| **Activity** | `/command-center` (`/activity`), `/orders`, `/blotter`, `/audit` | Persisted decisions, evidence, orders, fills and audit history; pipeline and execution telemetry on demand |
| **Research** | `/research`, `/strategies`, `/automation`, `/signals`, `/backtesting` | Research experiments, models, strategy lifecycle and testing |
| **Safety** | `/risk`, `/compliance`, `/reconciliation` | Risk, mandates, Shariah governance, purification and reconciliation |
| **System (secondary)** | `/system`, `/settings` | Detailed operational readiness, technical diagnostics and preferences |

The shared readiness summary is read-only and reports observed checks, not authorization to trade. Missing data and failed requests remain unverified; reported issues remain visible. The global kill switch and mobile mutation guard are unchanged. Manual order entry remains available in Orders and the desktop command palette.

See [docs/INTEGRATION_BLUEPRINT.md](docs/INTEGRATION_BLUEPRINT.md) for the full endpoint mapping, persistence vs on-demand boundaries, and mobile read-only safety matrix.

## Design System & Fonts

Built with an institutional **Material Design 3** tonal palette (light & dark themes, `#0e5a6d` / `#7fd0e3` primary accents, configurable `compact` / `comfortable` / `expanded` density wired to both CSS and AG Grid). `Plus Jakarta Sans`, `IBM Plex Sans`, and `IBM Plex Mono` (`tabular-nums`) are bundled via `@fontsource/*` in `src/main.tsx`.

## How it connects to the backend

This repo ships its own Docker image (`Dockerfile` + `nginx.conf.template`): nginx serves the built terminal at `/ui` (`/` redirects there) and proxies every other path and `/stream` to the backend (`API_UPSTREAM`, default `api:8000`). The backend's `docker-compose.yml` builds this image and serves the terminal on `:8080`.

## Stack

React 19, Vite 8, TypeScript 5.9, React Router 8, TanStack Query 5, BlueprintJS v6 (M3 token bridge), AG Grid 36, ECharts, Lightweight Charts, KLineCharts, Recharts, D3, `openapi-fetch` + `openapi-react-query` strictly typed against `src/api/schema.d.ts` (**166** backend OpenAPI paths), Biome, and Vitest.

## Layout

| Path | What it holds |
| --- | --- |
| `src/api/` | generated OpenAPI schema, client, shared query hooks, and invalidation groups |
| `src/components/intelligence/` | reusable `DecisionDetail`, `DecisionDrawer`, `EvaluateDecisionDialog`, `CopilotDrawer`, Digital Twin, Knowledge Graph, Portfolio Mandates, Shariah Governance, Research, and Market panels |
| `src/components/desk/` | `IntelligenceOverview`, `ActionInbox`, `DeskBrief` |
| `src/components/chart/` | candlestick charts, indicators, overlays, drawing, rule trades |
| `src/components/portfolio/` | live P&L stream, chart, and M3 heatmap |
| `src/components/volatility/` | interactive 3D volatility surface |
| `src/views/` | workspace screens wired to typed backend contracts |
| `src/shell/` | adaptive shell, M3 theme palette, density metrics, Command Palette (`Ctrl+K`), hotkeys, mobile safety guard, badges |
| `src/stream/` | live price streaming store |

## Paper-environment verification

The read-only authenticated smoke test is opt-in and does not create, cancel or
modify orders. Use an HTTPS origin (or a local authenticated tunnel), and set
credentials through your environment/secret manager, never in source or command
history.

- Set `ALGOTR_PAPER_URL` to the paper terminal/API origin.
- Set either `ALGOTR_API_TOKEN` or both `ALGOTR_BASIC_USER` and
  `ALGOTR_BASIC_PASSWORD`.
- Run `pnpm smoke:paper`.

The script requires an unauthenticated denial, confirms `account.paper === true` and broker-derived `account.paper_verified === true`
before querying other endpoints, and validates the read-only account, positions,
strategy catalog, automation, risk, backtests, benchmarks, execution traces,
decisions and readiness contracts. It prints only paths and pass/fail status.
This is an API smoke check, not evidence of broker fills, trading authorization,
or complete browser E2E coverage. Missing datasets and empty benchmark results
are not performance evidence. Use a trusted TLS endpoint or local SSH tunnel for credentials.

The build's initial Overview JS budget includes all statically imported chunks
of the app entry and lazy Overview route. It excludes optional charts, tables,
and other routes not required for first render. Run `pnpm check:bundle` after
building to catch regressions. The separate lazy Grid chunk has a 1 MB raw /
290 KB gzip budget and must remain outside the initial Overview closure.
Risk, Strategies, Backtesting and Settings have their own static import budgets.
The ECharts engine loads only when a chart is rendered; heatmap and treemap
registrations load independently. The bundle check also caps incremental Cartesian
chart payload (620 KB raw / 215 KB gzip) and rejects eager imports on those routes.

For read-only browser verification, install the pinned Playwright browser
(`pnpm exec playwright install chromium`) and run
`pnpm smoke:paper:browser` with the same environment variables. The script
preflights the API, checks rendered desktop workspaces and mobile monitoring/desktop-only access guards,
exercises read-only strategy search, chart expansion, backtest form and settings navigation, confirms
the PAPER badge, and requires successful account, holdings and readiness
reads. It denies all non-GET/HEAD requests and third-party connections,
blocks service workers and WebSockets, and never forwards credentials across
origins. It does not exercise order creation, real-time streaming or fills.
