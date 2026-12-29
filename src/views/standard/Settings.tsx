import { Button, ButtonGroup, Switch } from "@blueprintjs/core";
import { useNavigate } from "react-router";
import { useAccountQuery } from "../../api/queries";
import { useDetailLevel } from "../../shell/detailLevel";
import { ExperienceSwitch } from "../../shell/ExperienceSwitch";
import { accountEnvironment } from "../../shell/env";
import { setExperience } from "../../shell/experience";
import { setTimezone, useReducedMotion, useTimezone, ZONES, type Zone } from "../../shell/prefs";
import { useThemeControl } from "../../shell/theme";
import { currency, observed } from "./model";
import { LinkAction, Page, Panel, Pill, Unavailable } from "./shared";

export default function Settings() {
  const navigate = useNavigate();
  const [theme, setTheme] = useThemeControl();
  const [detailLevel, setDetailLevel] = useDetailLevel();
  const [reduced, setReduced] = useReducedMotion();
  const zone = useTimezone();
  const query = useAccountQuery();
  const account = observed(query);
  const env = accountEnvironment(account);
  const advanced = (path: string) => {
    setExperience("advanced");
    navigate(path);
  };
  return (
    <Page title="Settings">
      <Panel title="Account and setup">
        {!account ? (
          <Unavailable name="account" query={query} />
        ) : (
          <div className="consumer-status-line">
            <Pill tone={env === "paper" ? "success" : "warning"}>
              {env === "paper"
                ? "Practice account verified"
                : env === "live"
                  ? "Real-money account detected"
                  : "Account not verified"}
            </Pill>
            <span className="consumer-note">
              Equity {currency(account.equity, account.currency)} · Cash{" "}
              {currency(account.cash, account.currency)}
            </span>
          </div>
        )}
        <LinkAction to="/setup">Review account setup</LinkAction>
      </Panel>
      <Panel title="Appearance and detail">
        <div className="consumer-field">
          <span>Theme</span>
          <ButtonGroup>
            <Button
              active={theme === "light"}
              aria-pressed={theme === "light"}
              onClick={() => setTheme("light")}
            >
              Light
            </Button>
            <Button
              active={theme === "dark"}
              aria-pressed={theme === "dark"}
              onClick={() => setTheme("dark")}
            >
              Dark
            </Button>
          </ButtonGroup>
        </div>
        <div className="consumer-field">
          <span>Information detail</span>
          <ButtonGroup>
            <Button
              active={detailLevel === "guided"}
              aria-pressed={detailLevel === "guided"}
              onClick={() => setDetailLevel("guided")}
            >
              Guided
            </Button>
            <Button
              active={detailLevel === "detailed"}
              aria-pressed={detailLevel === "detailed"}
              onClick={() => setDetailLevel("detailed")}
            >
              Detailed
            </Button>
          </ButtonGroup>
        </div>
        <div className="consumer-field">
          <label htmlFor="consumer-timezone">Time zone</label>
          <select
            id="consumer-timezone"
            value={zone}
            onChange={(event) => setTimezone(event.currentTarget.value as Zone)}
          >
            {ZONES.map((value) => (
              <option key={value} value={value}>
                {value === "local"
                  ? "Device time"
                  : value === "America/New_York"
                    ? "New York"
                    : value}
              </option>
            ))}
          </select>
        </div>
        <Switch
          label="Reduce motion"
          checked={reduced}
          onChange={(event) => setReduced(event.currentTarget.checked)}
        />
      </Panel>
      <Panel title="Workspace mode">
        <p>
          Switch between <strong>Standard</strong> (plain-language overview for everyday investing)
          and <strong>Technical</strong> (full trading terminal with live markets, charts,
          strategies, signals, backtests, and audit tools). Both use the exact same safeguards.
        </p>
        <ExperienceSwitch />
        <div className="consumer-actions">
          <Button outlined icon="lab-test" onClick={() => advanced("/research")}>
            Open Research &amp; Strategies
          </Button>
          <Button outlined icon="notifications" onClick={() => advanced("/settings?tab=alerts")}>
            Alert delivery settings
          </Button>
        </div>
        <details className="consumer-details">
          <summary>Keyboard shortcuts</summary>
          <dl className="consumer-diagnostic-grid compact">
            <div>
              <dt>Search &amp; inspect any ticker</dt>
              <dd>Ctrl+K / Cmd+K</dd>
            </div>
            <div>
              <dt>Close inspector or dialog</dt>
              <dd>Esc</dd>
            </div>
          </dl>
        </details>
      </Panel>
    </Page>
  );
}
