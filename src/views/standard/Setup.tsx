import { Button, Callout } from "@blueprintjs/core";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAccountQuery, useAutomationQuery } from "../../api/queries";
import { percent } from "../../format";
import { accountEnvironment } from "../../shell/env";
import { writePref } from "../../shell/prefs";
import { AutomationEditor, RiskEditor } from "./editors";
import { currency, modeLabels, observed } from "./model";
import { SafetyChecks } from "./Protection";
import { Page, Panel, Pill, Unavailable } from "./shared";

const steps = ["Welcome", "Account", "Preferences", "Protection", "Review"];

export default function Setup() {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const accountQuery = useAccountQuery();
  const automationQuery = useAutomationQuery();
  const account = observed(accountQuery);
  const automation = observed(automationQuery);
  const env = accountEnvironment(account);
  return (
    <Page
      title="Set up ALGOTr"
      description="Review your account and preferences. Nothing is enabled just by following these steps."
    >
      <ol className="consumer-steps" aria-label="Setup progress">
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={index === step ? "step" : undefined}
            className={index === step ? "active" : index < step ? "complete" : ""}
          >
            <span>{index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {step === 0 && (
        <Panel title="Start with a practice account">
          <p>
            ALGOTr combines market research, Shariah screening and independent safety checks to
            evaluate investments. Start with a simulation, where you can review decisions and
            practice orders without risking real money.
          </p>
          <p>
            No AI model can guarantee investment results. You remain in control of the
            configuration.
          </p>
        </Panel>
      )}
      {step === 1 && (
        <Panel title="Verify your account">
          {!account ? (
            <Unavailable name="broker account" query={accountQuery} />
          ) : (
            <>
              <Pill tone={env === "paper" ? "success" : "warning"}>
                {env === "paper"
                  ? "Practice account verified"
                  : env === "live"
                    ? "Real-money account detected"
                    : "Practice account not verified"}
              </Pill>
              <p>Reported account status: {account.status}</p>
              <p>Reported cash: {currency(account.cash, account.currency)}</p>
              {account.trading_blocked && (
                <Callout intent="warning">The broker reports that trading is blocked.</Callout>
              )}
            </>
          )}
          {env !== "paper" && (
            <Callout intent="warning">
              ALGOTr cannot connect or replace broker credentials in this screen. Ask your
              deployment administrator to configure a simulated brokerage account, then refresh. You
              can continue browsing without enabling automation.
            </Callout>
          )}
          <Button minimal icon="refresh" onClick={() => void accountQuery.refetch()}>
            Refresh account
          </Button>
        </Panel>
      )}
      {step === 2 && (
        <Panel title="Review your current preferences">
          {!automation ? (
            <Unavailable name="automation preferences" query={automationQuery} />
          ) : (
            <dl className="consumer-diff">
              <dt>Current mode</dt>
              <dd>{modeLabels[automation.config.mode]}</dd>
              <dt>Share allocated to Autopilot</dt>
              <dd>{percent(automation.config.allocation)}</dd>
              <dt>Autopilot loss threshold</dt>
              <dd>{percent(automation.config.max_drawdown)}</dd>
            </dl>
          )}
          <p>
            You can adjust these values on the final step. Existing strategy, model and
            execution-engine settings will be preserved.
          </p>
        </Panel>
      )}
      {step === 3 && (
        <>
          <SafetyChecks />
          <RiskEditor />
        </>
      )}
      {step === 4 && (
        <>
          <Panel title="Review before starting">
            <p>
              Keep automation off, preview decisions without submitting broker trades, or request
              practice trading when account verification and the other safety checks allow it.
              Saving active settings can trigger an immediate run.
            </p>
            <p>
              Finishing this setup only records that you reviewed it on this device. It never
              submits an order or turns on Autopilot.
            </p>
          </Panel>
          <AutomationEditor />
        </>
      )}
      <div className="consumer-wizard-actions">
        <Button
          minimal
          disabled={step === 0}
          onClick={() => setStep((value) => value - 1)}
          icon="arrow-left"
        >
          Back
        </Button>
        <Link to="/">Continue browsing</Link>
        {step < steps.length - 1 ? (
          <Button
            intent="primary"
            onClick={() => setStep((value) => value + 1)}
            rightIcon="arrow-right"
          >
            Continue
          </Button>
        ) : (
          <Button
            intent="primary"
            onClick={() => {
              writePref("setup-reviewed", true);
              navigate("/");
            }}
          >
            Finish setup review
          </Button>
        )}
      </div>
    </Page>
  );
}
