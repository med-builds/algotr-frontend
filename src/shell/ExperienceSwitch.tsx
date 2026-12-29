import { Button, ButtonGroup } from "@blueprintjs/core";
import { useLocation, useNavigate } from "react-router";
import {
  isStandardPath,
  setExperience,
  standardPath,
  standardReturnPath,
  useExperience,
} from "./experience";

/**
 * Single unified mode switch shared across Standard and Technical top bars & settings.
 * Standard provides a calm, plain-language workspace; Technical opens the full trading terminal.
 */
export function ExperienceSwitch({ compact = false }: { compact?: boolean }) {
  const experience = useExperience();
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const returnPath = standardReturnPath(state);

  const chooseStandard = () => {
    setExperience("standard");
    if (experience === "advanced") {
      if (returnPath) {
        navigate(returnPath);
      } else if (isStandardPath(pathname)) {
        navigate(standardPath(pathname));
      } else {
        navigate("/");
      }
    }
  };

  const chooseTechnical = () => {
    setExperience("advanced");
    if (pathname === "/setup") {
      navigate("/");
    }
  };

  return (
    <ButtonGroup
      className={compact ? "experience-switch compact" : "experience-switch"}
      aria-label="Workspace mode"
    >
      <Button
        small
        active={experience === "standard"}
        aria-pressed={experience === "standard"}
        aria-label="Switch to standard experience"
        icon="home"
        title="Standard — plain-language overview for everyday investing"
        onClick={chooseStandard}
      >
        <span className="experience-switch-long">Standard</span>
        <span className="experience-switch-short">Std</span>
      </Button>
      <Button
        small
        active={experience === "advanced"}
        aria-pressed={experience === "advanced"}
        aria-label="Switch to technical experience"
        icon="timeline-line-chart"
        title="Technical — full trading terminal with charts, markets, strategies, signals & backtests"
        onClick={chooseTechnical}
      >
        <span className="experience-switch-long">Technical</span>
        <span className="experience-switch-short">Tech</span>
      </Button>
    </ButtonGroup>
  );
}
