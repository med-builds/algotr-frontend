import { Button, ButtonGroup, Switch } from "@blueprintjs/core";
import { useNavigate } from "react-router";
import { useAccountQuery } from "../../api/queries";
import { DetailLevelControl } from "../../shell/detailLevel";
import { accountEnvironment } from "../../shell/env";
import { setExperience } from "../../shell/experience";
import { setTimezone, useReducedMotion, useTimezone, ZONES, type Zone } from "../../shell/prefs";
import { useThemeControl } from "../../shell/theme";
import { observed } from "./model";
import { LinkAction, Page, Panel, Pill, Unavailable } from "./shared";

export default function Settings() {
  const navigate = useNavigate();
  const [theme, setTheme] = useThemeControl();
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
          <Pill tone={env === "paper" ? "success" : "warning"}>
            {env === "paper"
              ? "Practice account verified"
              : env === "live"
                ? "Real-money account detected"
                : "Account not verified"}
          </Pill>
        )}
        <LinkAction to="/setup">Review account setup</LinkAction>
      </Panel>
      <Panel title="Appearance">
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
      <Panel title="Information level">
        <p>
          Choose how much context appears across Home, Portfolio, Autopilot, Activity and
          Protection.
        </p>
        <DetailLevelControl />
        <p className="consumer-note">
          Technical view adds strategy identifiers, model and risk evidence, execution records, and
          position-level metrics. Both views use the same safeguards.
        </p>
      </Panel>
      <Panel title="More tools">
        <p>
          Use research, strategies, backtests, AI models, detailed risk tools and trading controls
          when you need them. You can switch back to the standard experience at any time.
        </p>
        <div className="consumer-actions">
          <Button outlined icon="dashboard" onClick={() => advanced("/research")}>
            Switch to Advanced
          </Button>
          <Button outlined onClick={() => advanced("/settings?tab=alerts")}>
            Advanced alert settings
          </Button>
        </div>
      </Panel>
    </Page>
  );
}
