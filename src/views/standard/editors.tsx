import { Button, Callout, Dialog, DialogBody, DialogFooter } from "@blueprintjs/core";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useMemo, useState } from "react";
import { api, detail, errorStatus } from "../../api/client";
import { invalidateSettings } from "../../api/invalidation";
import {
  useAccountQuery,
  useAutomationQuery,
  usePositionsQuery,
  useReadinessQuery,
} from "../../api/queries";
import type { components } from "../../api/schema";
import { percent, time } from "../../format";
import { useServerDraft } from "../../forms/serverDraft";
import { useDetailLevel } from "../../shell/detailLevel";
import { accountEnvironment } from "../../shell/env";
import { usePhone } from "../../shell/mobile";
import { type LimitUsage, riskUtilization } from "./insights";
import {
  automationChangeBlock,
  automationSummary,
  checkLabels,
  modeLabels,
  observed,
  protectionIssues,
  validPercent,
} from "./model";
import { LinkAction, Panel, Pill, Unavailable } from "./shared";

function PercentField({
  label,
  help,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  help: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="consumer-field">
      <label htmlFor={id}>{label}</label>
      <p id={`${id}-help`}>{help}</p>
      <div className="consumer-number">
        <input
          id={id}
          type="number"
          step="any"
          min={min}
          max={max}
          value={Number.isFinite(value) ? Number((value * 100).toFixed(4)) : ""}
          onChange={(event) => onChange(event.currentTarget.valueAsNumber / 100)}
          disabled={disabled}
          aria-describedby={`${id}-help`}
          aria-invalid={!validPercent(value, min, max)}
        />
        <span>%</span>
      </div>
      <small>
        {min}–{max}%
      </small>
    </div>
  );
}

function Review({
  title,
  children,
  open,
  onClose,
  onConfirm,
  blocked,
  busy,
  error,
}: {
  title: string;
  children: React.ReactNode;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  blocked: boolean;
  busy: boolean;
  error?: string;
}) {
  return (
    <Dialog
      isOpen={open}
      onClose={busy ? undefined : onClose}
      title={title}
      canOutsideClickClose={!busy}
      canEscapeKeyClose={!busy}
    >
      <DialogBody>
        <div className="consumer-review">
          {children}
          {error && <Callout intent="danger">{error}</Callout>}
        </div>
      </DialogBody>
      <DialogFooter
        actions={
          <>
            <Button disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button intent="primary" loading={busy} disabled={blocked || busy} onClick={onConfirm}>
              Confirm changes
            </Button>
          </>
        }
      />
    </Dialog>
  );
}

export function AutomationEditor() {
  const [detailLevel] = useDetailLevel();
  const detailed = detailLevel === "detailed";
  const client = useQueryClient();
  const phone = usePhone();
  const accountQuery = useAccountQuery();
  const automationQuery = useAutomationQuery();
  const readinessQuery = useReadinessQuery();
  const account = observed(accountQuery);
  const automation = observed(automationQuery);
  const readiness = observed(readinessQuery);
  const { draft, revision, dirty, conflict, setDraft, discard } = useServerDraft(
    automation?.config,
    automation?.config_revision,
  );
  const [review, setReview] = useState(false);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [checkError, setCheckError] = useState("");
  const save = api.useMutation("put", "/systematic/automation", {
    onError: (error) => {
      if ([412, 428].includes(errorStatus(error) ?? 0)) void invalidateSettings(client);
    },
    onSuccess: async () => {
      await invalidateSettings(client);
      discard();
      setReview(false);
      setFeedback("Automation settings saved. Review Activity and Protection for actual outcomes.");
    },
  });
  const blocked =
    phone ||
    checking ||
    save.isPending ||
    !automation ||
    !revision ||
    accountEnvironment(account) !== "paper" ||
    conflict;
  const reason = draft
    ? automationChangeBlock(account, automation, readiness, draft.mode)
    : undefined;
  const practiceBlock = automationChangeBlock(account, automation, readiness, "paper");
  const practiceIssues = readiness ? protectionIssues(readiness) : [];
  const valid =
    !!draft && validPercent(draft.allocation, 1, 100) && validPercent(draft.max_drawdown, 2, 50);
  const submit = async () => {
    if (!draft || !revision || blocked || reason || !dirty || !valid) return;
    setChecking(true);
    setCheckError("");
    try {
      const [a, run, safety] = await Promise.all([
        accountQuery.refetch(),
        automationQuery.refetch(),
        readinessQuery.refetch(),
      ]);
      const current = observed(run);
      const issue = automationChangeBlock(observed(a), current, observed(safety), draft.mode);
      if (issue || current?.config_revision !== revision) {
        setCheckError(
          issue ??
            "Settings changed while you were reviewing. Discard and review the latest values.",
        );
        return;
      }
      await save.mutateAsync({ body: draft, params: { header: { "If-Match": revision } } });
    } catch (error) {
      setCheckError(detail(error));
    } finally {
      setChecking(false);
    }
  };
  return (
    <Panel title="Autopilot mode">
      {!draft || !automation ? (
        <Unavailable name="automation preferences" query={automationQuery} />
      ) : (
        <>
          <div className="consumer-status-line">
            <span>Current status</span>
            <Pill
              tone={automation.halted || automation.kill_state !== "normal" ? "danger" : "neutral"}
            >
              {automationSummary(automation, account)}
            </Pill>
          </div>
          {automation.next_run && (
            <p className="consumer-note">Next scheduled run: {time(automation.next_run)}</p>
          )}
          {detailed && (
            <dl className="consumer-diagnostic-grid compact">
              <div>
                <dt>Configuration revision</dt>
                <dd>{revision ?? "Unavailable"}</dd>
              </div>
              <div>
                <dt>Engine</dt>
                <dd>{automation.config.engine}</dd>
              </div>
              <div>
                <dt>Active strategy IDs</dt>
                <dd>{automation.config.strategies.join(", ") || "None reported"}</dd>
              </div>
              <div>
                <dt>Automatic scheduling</dt>
                <dd>{automation.config.automatic ? "Enabled" : "Disabled"}</dd>
              </div>
              <div>
                <dt>Kill state</dt>
                <dd>{automation.kill_state}</dd>
              </div>
              <div>
                <dt>Last reported run</dt>
                <dd>{automation.runs[0]?.time ? time(automation.runs[0].time) : "Unavailable"}</dd>
              </div>
            </dl>
          )}
          {automation.halted && <LinkAction to="/risk">Review the emergency stop</LinkAction>}
          {phone && (
            <Callout compact>
              Review on this device. Use a larger screen to save trading settings.
            </Callout>
          )}
          {accountEnvironment(account) !== "paper" && (
            <Callout intent="warning" compact>
              Practice account verification is required to save changes.
            </Callout>
          )}
          <fieldset className="consumer-fieldset" disabled={blocked}>
            <legend>What should Autopilot do?</legend>
            {(["off", "dry-run", "paper"] as const).map((mode) => (
              <label
                key={mode}
                className={`consumer-option ${draft.mode === mode ? "selected" : ""}`}
              >
                <input
                  type="radio"
                  name="automation-mode"
                  checked={draft.mode === mode}
                  disabled={
                    draft.mode !== mode &&
                    Boolean(automationChangeBlock(account, automation, readiness, mode))
                  }
                  onChange={() => {
                    setFeedback("");
                    setDraft({ ...draft, mode });
                  }}
                />
                <span>
                  <strong>
                    {modeLabels[mode]}
                    {automation.config.mode === mode ? " · Current" : ""}
                  </strong>
                  <small>
                    {mode === "off"
                      ? "No new scheduled automation runs. Existing holdings and orders are not canceled."
                      : mode === "dry-run"
                        ? "Prepare decisions without submitting broker trades."
                        : "Send eligible orders to the verified simulated brokerage account, subject to all safety gates."}
                  </small>
                </span>
              </label>
            ))}
          </fieldset>
          {draft.mode !== "paper" && practiceBlock && (
            <Callout compact intent="warning">
              <strong>Practice trading is unavailable</strong>
              <p>{practiceBlock}</p>
              {practiceIssues.length > 0 && (
                <ul>
                  {practiceIssues.map((check) => (
                    <li key={check.name}>
                      {checkLabels[check.name] ?? check.name}: {check.detail}
                    </li>
                  ))}
                </ul>
              )}
              <LinkAction to="/risk">Review protection</LinkAction>
            </Callout>
          )}
          <details className="consumer-details" open={detailed || undefined}>
            <summary>
              Allocation and loss limit
              {dirty &&
              (draft.allocation !== automation.config.allocation ||
                draft.max_drawdown !== automation.config.max_drawdown)
                ? " · Unsaved changes"
                : ""}
            </summary>
            <p>
              Current allocation: {percent(automation.config.allocation)} · Loss threshold:{" "}
              {percent(automation.config.max_drawdown)}
            </p>
            <div className="consumer-grid">
              <PercentField
                label="Account share for Autopilot"
                help="Maximum share allocated to the automated strategy book."
                value={draft.allocation}
                min={1}
                max={100}
                disabled={blocked}
                onChange={(allocation) => setDraft({ ...draft, allocation })}
              />
              <PercentField
                label="Autopilot loss limit"
                help="Drawdown threshold for the automation protection to flatten its book; not a guaranteed maximum loss."
                value={draft.max_drawdown}
                min={2}
                max={50}
                disabled={blocked}
                onChange={(max_drawdown) => setDraft({ ...draft, max_drawdown })}
              />
            </div>
          </details>
          {!valid && (
            <Callout compact intent="warning">
              Review the allocation and loss limit before saving.
            </Callout>
          )}
          {conflict && (
            <Callout intent="warning">
              Settings changed on the server. Discard your edits and review the current settings.
            </Callout>
          )}
          {reason && (
            <Callout intent="warning" compact>
              {reason}
            </Callout>
          )}
          <div className="consumer-actions">
            <Button
              intent="primary"
              disabled={blocked || !!reason || !dirty || !valid}
              onClick={() => {
                save.reset();
                setCheckError("");
                setReview(true);
              }}
            >
              Review changes
            </Button>
            {dirty && (
              <Button
                minimal
                disabled={checking || save.isPending}
                onClick={() => {
                  discard();
                  setReview(false);
                  setCheckError("");
                }}
              >
                Discard changes
              </Button>
            )}
          </div>
          {feedback && <p role="status">{feedback}</p>}
          <Review
            title="Review automation changes"
            open={review}
            busy={checking || save.isPending}
            blocked={blocked || !!reason || !dirty || !valid}
            onClose={() => setReview(false)}
            onConfirm={() => void submit()}
            error={checkError || (save.error ? detail(save.error) : undefined)}
          >
            <dl className="consumer-diff">
              <dt>Mode</dt>
              <dd>
                {modeLabels[automation.config.mode]} → {modeLabels[draft.mode]}
              </dd>
              <dt>Account share</dt>
              <dd>
                {percent(automation.config.allocation)} → {percent(draft.allocation)}
              </dd>
              <dt>Loss threshold</dt>
              <dd>
                {percent(automation.config.max_drawdown)} → {percent(draft.max_drawdown)}
              </dd>
            </dl>
            <Callout intent="warning">
              {draft.mode !== "off"
                ? "Saving changed active settings can trigger an immediate run. Practice orders require independent authorization; preview mode does not submit broker orders."
                : "Turning off scheduled automation does not cancel open orders or sell holdings."}
            </Callout>
            <p>
              All existing advanced strategy and engine settings stay unchanged. No real-money
              trading can be enabled here.
            </p>
          </Review>
        </>
      )}
    </Panel>
  );
}

type Limits = components["schemas"]["RiskLimits"];
const fields: { key: keyof Limits; label: string; help: string; min: number; max: number }[] = [
  {
    key: "position_share",
    label: "Maximum in one investment",
    help: "Limit the share of account value in a single position.",
    min: 1,
    max: 100,
  },
  {
    key: "sector_share",
    label: "Maximum in one industry",
    help: "Limit concentration in one market sector.",
    min: 1,
    max: 100,
  },
  {
    key: "daily_loss",
    label: "Daily loss stop",
    help: "Threshold at which new risk can be restricted. It does not guarantee losses will stop there.",
    min: 0.1,
    max: 50,
  },
];

function LimitMeter({ usage }: { usage: LimitUsage }) {
  const fillPct = Math.min(100, Math.max(0, usage.ratio * 100));
  return (
    <div className={`consumer-limit-meter ${usage.status}`}>
      <div className="consumer-limit-meta">
        <span>{usage.subject}</span>
        <strong>
          {percent(usage.used, 1)} / {percent(usage.limit, 1)}
          {usage.status === "breach" ? " · Over cap" : usage.status === "warn" ? " · Near cap" : ""}
        </strong>
      </div>
      <div
        className="consumer-meter-track"
        role="progressbar"
        aria-valuenow={Math.round(fillPct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${usage.subject} usage`}
      >
        <div className="consumer-meter-fill" style={{ width: `${fillPct}%` }} />
      </div>
    </div>
  );
}

export function RiskEditor({ compact = false }: { compact?: boolean } = {}) {
  const [editing, setEditing] = useState(!compact);
  const phone = usePhone();
  const client = useQueryClient();
  const accountQuery = useAccountQuery();
  const positionsQuery = usePositionsQuery();
  const limitsQuery = api.useQuery("get", "/settings/limits");
  const account = observed(accountQuery);
  const positions = observed(positionsQuery);
  const limits = observed(limitsQuery);
  const saved = useMemo(() => {
    if (!limits) return undefined;
    const { settings_revision: _revision, ...values } = limits;
    return values;
  }, [limits]);
  const usage = useMemo(
    () => riskUtilization(account, positions, saved),
    [account, positions, saved],
  );
  const { draft, revision, dirty, conflict, setDraft, discard } = useServerDraft(
    saved,
    limits?.settings_revision,
  );
  const [review, setReview] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const [feedback, setFeedback] = useState("");
  const save = api.useMutation("put", "/settings/limits", {
    onError: (error) => {
      if ([412, 428].includes(errorStatus(error) ?? 0)) void invalidateSettings(client);
    },
    onSuccess: async () => {
      await invalidateSettings(client);
      discard();
      setReview(false);
      setFeedback("Protection limits saved.");
      if (compact) setEditing(false);
    },
  });
  const blocked =
    phone ||
    accountEnvironment(account) !== "paper" ||
    !revision ||
    conflict ||
    checking ||
    save.isPending;
  const valid =
    !!draft && fields.every((field) => validPercent(draft[field.key], field.min, field.max));
  const submit = async () => {
    if (!draft || !revision || blocked || !dirty || !valid) return;
    setChecking(true);
    setCheckError("");
    try {
      const [a, l] = await Promise.all([accountQuery.refetch(), limitsQuery.refetch()]);
      if (
        accountEnvironment(observed(a)) !== "paper" ||
        observed(l)?.settings_revision !== revision
      ) {
        setCheckError("Account or settings changed. Review the current values before saving.");
        return;
      }
      await save.mutateAsync({ body: draft, params: { header: { "If-Match": revision } } });
    } catch (error) {
      setCheckError(detail(error));
    } finally {
      setChecking(false);
    }
  };
  return (
    <Panel title="Your protection limits">
      {!draft || !saved ? (
        <Unavailable name="protection limits" query={limitsQuery} />
      ) : (
        <>
          {phone && <Callout compact>Use a larger screen to change protection limits.</Callout>}
          {accountEnvironment(account) !== "paper" && (
            <Callout intent="warning" compact>
              A verified practice account is required to save changes.
            </Callout>
          )}
          {compact && (!editing || phone) ? (
            <>
              <dl className="consumer-limits">
                {fields.map((field) => {
                  const meter =
                    field.key === "position_share"
                      ? usage.position_share
                      : field.key === "daily_loss"
                        ? usage.daily_loss
                        : undefined;
                  return (
                    <div key={field.key} className="consumer-limit-row">
                      <div className="consumer-limit-head">
                        <dt>{field.label}</dt>
                        <dd>{percent(saved[field.key])}</dd>
                      </div>
                      {meter && <LimitMeter usage={meter} />}
                    </div>
                  );
                })}
              </dl>
              {!phone && (
                <div className="consumer-actions">
                  <Button
                    disabled={blocked}
                    onClick={() => {
                      setFeedback("");
                      setEditing(true);
                    }}
                  >
                    Change limits
                  </Button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="consumer-grid three">
                {fields.map((field) => (
                  <PercentField
                    key={field.key}
                    label={field.label}
                    help={field.help}
                    min={field.min}
                    max={field.max}
                    value={draft[field.key]}
                    disabled={blocked}
                    onChange={(value) => setDraft({ ...draft, [field.key]: value })}
                  />
                ))}
              </div>
              {conflict && (
                <Callout intent="warning">
                  Settings changed. Discard and review the latest values.
                </Callout>
              )}
              <div className="consumer-actions">
                <Button
                  intent="primary"
                  disabled={blocked || !dirty || !valid}
                  onClick={() => {
                    save.reset();
                    setCheckError("");
                    setReview(true);
                  }}
                >
                  Review limits
                </Button>
                {(dirty || compact) && (
                  <Button
                    minimal
                    disabled={checking || save.isPending}
                    onClick={() => {
                      discard();
                      setReview(false);
                      if (compact) setEditing(false);
                    }}
                  >
                    {compact ? "Cancel editing" : "Discard changes"}
                  </Button>
                )}
              </div>
            </>
          )}
          {feedback && <p role="status">{feedback}</p>}
          <Review
            title="Review protection limits"
            open={review}
            onClose={() => setReview(false)}
            onConfirm={() => void submit()}
            busy={checking || save.isPending}
            blocked={blocked || !dirty || !valid}
            error={checkError || (save.error ? detail(save.error) : undefined)}
          >
            <dl className="consumer-diff">
              {fields.map((field) => (
                <div key={field.key}>
                  <dt>{field.label}</dt>
                  <dd>
                    {percent(saved[field.key])} → {percent(draft[field.key])}
                  </dd>
                </div>
              ))}
            </dl>
            <Callout intent="warning">
              Increasing a limit can allow larger losses or positions. Other limits and independent
              order checks stay in place.
            </Callout>
          </Review>
        </>
      )}
    </Panel>
  );
}
