import { Button, Callout } from "@blueprintjs/core";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAccountQuery } from "../../api/queries";
import { accountEnvironment } from "../../shell/env";
import { writePref } from "../../shell/prefs";
import { AutomationEditor } from "./editors";
import { currency, observed } from "./model";
import { SafetyChecks } from "./Protection";
import { Page, Panel, Pill, Unavailable } from "./shared";

const steps = ["Account", "Protection", "Autopilot"];

export default function Setup() {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const accountQuery = useAccountQuery();
  const account = observed(accountQuery);
  const env = accountEnvironment(account);
  return (
    <Page
      title="Set up ALGOTr"
      description="Three steps to review your account. Nothing turns on automatically."
    >
      <ol className="consumer-steps" aria-label="Setup progress">
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={index === step ? "step" : undefined}
            className={index === step ? "active" : index < step ? "complete" : ""}
          >
            <button type="button" className="consumer-step-btn" onClick={() => setStep(index)}>
              <span>{index + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>
      {step === 0 && (
        <Panel title="Check your practice account">
          <p>Practice uses a simulated brokerage account, not real-money orders.</p>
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
              <div className="consumer-metric-inline">
                <span>Reported cash</span>
                <strong>{currency(account.cash, account.currency)}</strong>
              </div>
              {account.trading_blocked && (
                <Callout compact intent="warning">
                  The broker reports that trading is blocked.
                </Callout>
              )}
              {env !== "paper" && (
                <Button minimal icon="refresh" onClick={() => void accountQuery.refetch()}>
                  Refresh account
                </Button>
              )}
            </>
          )}
          {!accountQuery.isPending && env !== "paper" && (
            <Callout compact intent="warning">
              Ask the service administrator to connect and verify a practice account. You can finish
              reviewing setup without enabling automation.
            </Callout>
          )}
        </Panel>
      )}
      {step === 1 && <SafetyChecks compact />}
      {step === 2 && (
        <>
          <AutomationEditor />
          <p className="consumer-note">
            Only an explicitly reviewed and confirmed change updates automation. Finishing setup
            just records that you reviewed it.
          </p>
        </>
      )}
      <div className="consumer-wizard-actions">
        {step > 0 && (
          <Button minimal onClick={() => setStep((value) => value - 1)} icon="arrow-left">
            Back
          </Button>
        )}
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
