import { Button, ButtonGroup } from "@blueprintjs/core";
import { useCallback, useSyncExternalStore } from "react";
import { readPref, writePref } from "./prefs";

export type DetailLevel = "guided" | "detailed";

function readLevel(): DetailLevel {
  return readPref<DetailLevel>("detail-level", "guided") === "detailed" ? "detailed" : "guided";
}

let current = readLevel();
const listeners = new Set<() => void>();

export function setDetailLevel(level: DetailLevel) {
  current = level;
  writePref("detail-level", level);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === "algotr-pref:detail-level" || event.key === null) {
      current = readLevel();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useDetailLevel() {
  const level = useSyncExternalStore(
    subscribe,
    () => current,
    () => "guided",
  );
  const setLevel = useCallback((next: DetailLevel) => setDetailLevel(next), []);
  return [level, setLevel] as const;
}

export function DetailLevelControl({ compact = false }: { compact?: boolean }) {
  const [level, setLevel] = useDetailLevel();
  return (
    <ButtonGroup
      className={compact ? "detail-level-control compact" : "detail-level-control"}
      aria-label="Information level"
    >
      <Button
        small
        active={level === "guided"}
        aria-pressed={level === "guided"}
        aria-label="Overview view"
        icon="dashboard"
        title="Overview view"
        onClick={() => setLevel("guided")}
      >
        <span className="detail-level-long">Overview</span>
        <span className="detail-level-short">Overview</span>
      </Button>
      <Button
        small
        active={level === "detailed"}
        aria-pressed={level === "detailed"}
        aria-label="Technical view"
        icon="timeline-line-chart"
        title="Technical view"
        onClick={() => setLevel("detailed")}
      >
        <span className="detail-level-long">Technical</span>
        <span className="detail-level-short">Tech</span>
      </Button>
    </ButtonGroup>
  );
}
