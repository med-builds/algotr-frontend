# Standard and Advanced experiences

Standard is the default for a fresh browser. The existing terminal remains available through Settings → Switch to Advanced. The Standard button in Advanced returns to Home, or to the originating Standard view when an Advanced detail was opened from it. Opening a detail does not change the stored preference. Preferences are stored on the current device; they do not change backend automation configuration. A separate Overview/Technical preference controls how much operational and quantitative evidence appears in Standard. Overview keeps familiar labels and puts the main account picture, status and actions first. Technical view surfaces actual engine and strategy identifiers, configuration revision, readiness time and state, per-position prices and quantities, complete checks, and execution evidence. The preference is available in the Standard top bar and Settings, and applies consistently across views. It does not change model behavior, trading configuration, or safety gates. Existing advanced-only deep links still work.

## Backend contracts

| View | Existing backend evidence |
| --- | --- |
| Home | Account, automation, readiness, recent decisions |
| Portfolio | Account, holdings, recorded account value history |
| Autopilot | Account verification, automation status and versioned configuration, readiness |
| Activity | Persisted decisions, decision-specific linked command events/orders/fills, broker orders, automation execution traces and alerts |
| Protection | Consolidated readiness, Shariah holding screening, broker/ledger reconciliation, versioned risk limits |
| Setup | Account verification and review of existing preferences and checks; separate explicit conditional writes only |
| Settings | Local preferences, account status, links to the existing Advanced settings |

Standard does not create strategies, select replacement models, submit manual orders, or enable live trading. It does not expose an emergency-stop resume action: resuming resets drawdown tracking and can schedule a run, so the existing Advanced controls are required for that operation. Emergency stop remains accessible, including on phones. A stop request is not a guarantee of liquidation; the broker records must be checked afterward.

Practice and configuration changes require a broker-confirmed practice account. Starting practice trading also requires the reported independent readiness checks to be clear (the current mode and individual order authorization are not startup prerequisites). This is a conservative presentation gate, not a substitute for backend checks. Preview only does not submit broker orders. Mode/configuration writes can trigger an immediate run and must be explicitly reviewed; the current configuration revision is sent using If-Match, and the account and relevant evidence are refreshed before submitting. Existing advanced settings are preserved. Trading settings are read-only on phones. Setup has three steps (Account, Protection and Autopilot); finishing setup merely stores a local review flag. Home presents a single contextual next step. Protection groups failed and missing evidence separately from reported passing checks; limit editing is disclosed explicitly. Activity separates decisions, orders and alerts; execution traces and account history load only on request. Critical alerts remain visible until acknowledged or cleared; acknowledgement does not resolve an underlying safety restriction.

Account history uses only returned observations and is labeled account value, not investment return. No cash, positions, readiness, or execution records are invented. Errors and stale responses are shown as unavailable. A decision and a broker order are separate records; only explicit decision trace links associate them. The backend has no credential-connection endpoint in this contract: users must configure the verified practice broker through deployment administration.

## Verification

Run `pnpm check`, `pnpm build`, and `pnpm check:bundle`. The latter budgets both Standard Home and the Advanced Overview, and ensures the large grid stays lazy. Run the existing authenticated read-only browser smoke against the local Caddy/FastAPI/Postgres fixture or a verified paper environment. It checks both experiences, desktop and phone navigation, setup and reviewed edit/discard flows, blocks writes and does not send broker orders. An optional `ALGOTR_SMOKE_SCREENSHOTS` directory records Standard Home, Autopilot, Activity and Protection screenshots; use only in a sanitized test environment.
