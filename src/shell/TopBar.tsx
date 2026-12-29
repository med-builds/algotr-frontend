import { Button, ButtonGroup, Menu, MenuItem, PopoverNext, Switch } from "@blueprintjs/core";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useAccountQuery } from "../api/queries";
import { Alerts } from "./Alerts";
import { emit } from "./commands";
import { PRIMARY_DENSITIES, useDensity } from "./density";
import { EnvChip } from "./EnvChip";
import { ExperienceSwitch } from "./ExperienceSwitch";
import { accountEnvironment } from "./env";
<<<<<<< HEAD
import { setExperience, useExperience } from "./experience";
||||||| parent of ed065e1 (Improve access to technical workspaces)
import { setExperience, standardReturnPath, useExperience } from "./experience";
=======
import { isStandardPath, setExperience, standardReturnPath, useExperience } from "./experience";
>>>>>>> ed065e1 (Improve access to technical workspaces)
import { HealthStatus } from "./Footer";
import { KillSwitch } from "./KillSwitch";
import { usePhone } from "./mobile";
import {
  prefersOsReducedMotion,
  setTimezone,
  useReducedMotion,
  useTimezone,
  ZONES,
  type Zone,
} from "./prefs";
import { type Theme, useThemeControl } from "./theme";
import { activeTabForPath, WORKSPACES, workspaceForPath } from "./workspaces";

interface Props {
  theme?: Theme;
  toggleTheme?: () => void;
  onOpenCopilot: () => void;
}

const ZONE_LABELS: Record<Zone, string> = {
  local: "Local",
  UTC: "UTC",
  "America/New_York": "New York",
};

export function TopBar(props: Props) {
  return useExperience() === "standard" ? (
    <StandardTopBar theme={props.theme} toggleTheme={props.toggleTheme} />
  ) : (
    <AdvancedTopBar {...props} />
  );
}

function StandardTopBar({
  theme: propTheme,
  toggleTheme,
}: {
  theme?: Theme;
  toggleTheme?: () => void;
}) {
  const account = useAccountQuery();
  const env = accountEnvironment(
    account.data,
    account.isError || Date.now() - account.dataUpdatedAt > 120_000,
  );
  const [ctxTheme, setTheme] = useThemeControl();
  const theme = propTheme ?? ctxTheme;
  const navigate = useNavigate();
<<<<<<< HEAD
  const onToggleTheme = () => {
    if (toggleTheme) toggleTheme();
    else setTheme(theme === "dark" ? "light" : "dark");
  };
||||||| parent of ed065e1 (Improve access to technical workspaces)
=======
  const { pathname, search, hash } = useLocation();
>>>>>>> ed065e1 (Improve access to technical workspaces)
  return (
    <header className="shell-top standard-top">
      <span
        role="status"
        className={`standard-account ${env === "paper" ? "practice" : "unverified"}`}
      >
        {env === "paper"
          ? "Practice account"
          : env === "live"
            ? "Real-money account"
            : "Account unverified"}
      </span>
      <div className="top-spacer" />
<<<<<<< HEAD
      <ExperienceSwitch compact />
      <Button
        minimal
        className="standard-theme-btn"
        icon={theme === "dark" ? "lightbulb" : "moon"}
        aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        onClick={onToggleTheme}
      />
||||||| parent of ed065e1 (Improve access to technical workspaces)
      <DetailLevelControl compact />
=======
      <StandardWorkspacePicker returnPath={`${pathname}${search}${hash}`} />
      <Button
        minimal
        icon="search"
        aria-label="Search tools"
        title="Search workspaces and tools (Ctrl+K)"
        onClick={() => emit("palette")}
      >
        <span className="standard-search-label">Search</span>
      </Button>
      <DetailLevelControl compact />
>>>>>>> ed065e1 (Improve access to technical workspaces)
      <Alerts plain />
      <Button minimal icon="cog" aria-label="Settings" onClick={() => navigate("/settings")} />
      <KillSwitch plain />
    </header>
  );
}
<<<<<<< HEAD

||||||| parent of ed065e1 (Improve access to technical workspaces)
=======

function StandardWorkspacePicker({ returnPath }: { returnPath: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const workspaces = WORKSPACES.filter((workspace) => workspace.id !== "overview");
  return (
    <PopoverNext
      isOpen={open}
      onInteraction={setOpen}
      placement="bottom-end"
      content={
        <div className="standard-tools-popover">
          <div className="standard-tools-heading">
            <h2>Workspaces and tools</h2>
            <span>Research, monitor, and manage from here.</span>
          </div>
          <div className="standard-tools-grid">
            {workspaces.map((workspace) => (
              <section className="standard-tools-group" key={workspace.id}>
                <h2>{workspace.label}</h2>
                <Menu>
                  {workspace.tabs.map((tab) => (
                    <MenuItem
                      key={tab.path}
                      icon={tab.icon}
                      text={tab.label}
                      onClick={() => {
                        setOpen(false);
                        navigate(
                          tab.path,
                          isStandardPath(tab.path)
                            ? undefined
                            : { state: { standardReturn: returnPath } },
                        );
                      }}
                    />
                  ))}
                </Menu>
              </section>
            ))}
          </div>
          <p className="standard-tools-footer">
            Detailed controls and evidence stay available in each workspace.
          </p>
        </div>
      }
    >
      <Button
        minimal
        icon="applications"
        rightIcon="caret-down"
        aria-label="Open workspaces and tools"
        aria-expanded={open}
      >
        <span className="standard-workspaces-label">Workspaces</span>
      </Button>
    </PopoverNext>
  );
}
>>>>>>> ed065e1 (Improve access to technical workspaces)
function AdvancedTopBar({ theme: propTheme, onOpenCopilot }: Props) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const phone = usePhone();
  const [ctxTheme, setTheme] = useThemeControl();
  const theme = propTheme ?? ctxTheme;
  const [density, setDensity] = useDensity();
  const [reducedMotion, setReducedMotion] = useReducedMotion();
  const zone = useTimezone();
  const osReducedMotion = prefersOsReducedMotion();
  const [prefsOpen, setPrefsOpen] = useState(false);

  const workspace = workspaceForPath(pathname);
  const tab = activeTabForPath(workspace, pathname);
  const contextLabel =
    workspace.tabs.length > 1 && tab.label !== workspace.label
      ? `${workspace.label} · ${tab.label}`
      : workspace.label;

  return (
    <header className="shell-top">
      <span role="status">
        <EnvChip large />
      </span>
      <span className="top-workspace-title">{contextLabel}</span>
      <div className="top-spacer" />
      <ExperienceSwitch compact />
      <HealthStatus />
      <Alerts />
      {!phone ? (
        <Button
          minimal
          icon="chat"
          style={{ minWidth: 44, minHeight: 44 }}
          aria-label="Evidence Copilot"
          title="Evidence Copilot (grounded Q&A)"
          onClick={onOpenCopilot}
        />
      ) : null}
      <Button
        minimal
        icon="search"
        style={{ minWidth: 44, minHeight: 44 }}
        aria-label="Search & command palette (Ctrl+K)"
        title="Search & command palette (Ctrl+K)"
        onClick={() => emit("palette")}
      />
      <PopoverNext
        isOpen={prefsOpen}
        onInteraction={setPrefsOpen}
        placement="bottom-end"
        content={
          <div className="stack-sm" style={{ padding: 14, width: 292 }}>
            <div className="panel-head">
              <strong style={{ fontSize: 13 }}>Quick preferences</strong>
              <Button
                minimal
                small
                icon="cog"
                rightIcon="arrow-right"
                onClick={() => {
                  setPrefsOpen(false);
                  setExperience("advanced");
                  navigate("/settings?tab=general");
                }}
              >
                Settings
              </Button>
            </div>
            <div className="stack-xs">
              <span className="figure-label">Theme</span>
              <ButtonGroup fill>
                <Button
                  small
                  icon="lightbulb"
                  active={theme === "light"}
                  aria-pressed={theme === "light"}
                  onClick={() => setTheme("light")}
                >
                  Light
                </Button>
                <Button
                  small
                  icon="moon"
                  active={theme === "dark"}
                  aria-pressed={theme === "dark"}
                  onClick={() => setTheme("dark")}
                >
                  Dark
                </Button>
              </ButtonGroup>
            </div>
            <div className="stack-xs">
              <span className="figure-label">Density</span>
              <ButtonGroup fill>
                {PRIMARY_DENSITIES.map((option) => (
                  <Button
                    key={option.id}
                    small
                    active={density === option.id}
                    aria-pressed={density === option.id}
                    title={option.description}
                    onClick={() => setDensity(option.id)}
                  >
                    {option.label}
                  </Button>
                ))}
              </ButtonGroup>
            </div>
            <div className="stack-xs">
              <span className="figure-label">Timezone</span>
              <ButtonGroup fill>
                {ZONES.map((z) => (
                  <Button
                    key={z}
                    small
                    active={zone === z}
                    aria-pressed={zone === z}
                    onClick={() => setTimezone(z)}
                  >
                    {ZONE_LABELS[z]}
                  </Button>
                ))}
              </ButtonGroup>
            </div>
            <Switch
              className="m-0"
              checked={reducedMotion}
              label="Reduce motion"
              onChange={(event) => setReducedMotion(event.currentTarget.checked)}
            />
            {osReducedMotion ? (
              <span className="muted" style={{ fontSize: 11.5 }}>
                OS prefers-reduced-motion is enabled.
              </span>
            ) : null}
          </div>
        }
      >
        <Button
          minimal
          icon="settings"
          style={{ minWidth: 44, minHeight: 44 }}
          aria-label="Quick preferences"
          title="Theme, density, reduced motion & timezone"
        />
      </PopoverNext>
      <KillSwitch />
    </header>
  );
}
