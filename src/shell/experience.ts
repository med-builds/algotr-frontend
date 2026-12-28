import type { IconName } from "@blueprintjs/icons";
import { useSyncExternalStore } from "react";
import { useLocation } from "react-router";
import { readPref, writePref } from "./prefs";

export type Experience = "standard" | "advanced";
export const STANDARD_DESTINATIONS: { path: string; label: string; icon: IconName }[] = [
  { path: "/", label: "Home", icon: "home" },
  { path: "/positions", label: "Portfolio", icon: "pie-chart" },
  { path: "/automation", label: "Autopilot", icon: "automatic-updates" },
  { path: "/command-center", label: "Activity", icon: "history" },
  { path: "/risk", label: "Protection", icon: "shield" },
];

export function standardPath(path: string) {
  return path === "/dashboard" ? "/" : path === "/activity" ? "/command-center" : path;
}

export function isStandardPath(path: string) {
  return (
    STANDARD_DESTINATIONS.some((item) => item.path === standardPath(path)) ||
    ["/setup", "/settings"].includes(path)
  );
}

export function effectiveExperience(preferred: Experience, path: string): Experience {
  return path === "/setup" || (preferred === "standard" && isStandardPath(path))
    ? "standard"
    : "advanced";
}

function readExperience(): Experience {
  return readPref<string>("experience", "standard") === "advanced" ? "advanced" : "standard";
}

let preferred = readExperience();
const listeners = new Set<() => void>();
export function setExperience(next: Experience) {
  preferred = next;
  writePref("experience", next);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === "algotr-pref:experience" || event.key === null) {
      preferred = readExperience();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useExperience() {
  const preference = useSyncExternalStore(
    subscribe,
    () => preferred,
    () => "standard" as Experience,
  );
  const { pathname } = useLocation();
  return effectiveExperience(preference, pathname);
}
