import { Button, Callout, ProgressBar } from "@blueprintjs/core";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { WorkspaceTabs } from "../components/WorkspaceTabs";
import { normalizeSymbol } from "../forms/validation";
import { useCommand, useFocusedSymbol } from "./commands";
import { useDensity } from "./density";
import { EnvTint } from "./EnvTint";
import { useExperience } from "./experience";
import { CriticalStrip, StaleBanner } from "./Freshness";
import { Hotkeys } from "./Hotkeys";
import { allowedOnPhone, usePhone } from "./mobile";
import { useEffectiveReducedMotion, usePref, useTimezone } from "./prefs";
import { Sidebar } from "./Sidebar";
import { SymbolDrawerContext } from "./symbolDrawer";
import { TopBar } from "./TopBar";
import { ThemeActionContext, ThemeContext, useTheme } from "./theme";
import { TicketContext, type TicketStart } from "./ticket";

const CopilotDrawer = lazy(() =>
  import("../components/intelligence/CopilotDrawer").then(({ CopilotDrawer }) => ({
    default: CopilotDrawer,
  })),
);
const EvaluateDecisionDialog = lazy(() =>
  import("../components/intelligence/DecisionDetail").then(({ EvaluateDecisionDialog }) => ({
    default: EvaluateDecisionDialog,
  })),
);
const SymbolDrawer = lazy(() =>
  import("../components/SymbolDrawer").then(({ SymbolDrawer }) => ({ default: SymbolDrawer })),
);
const OrderTicket = lazy(() =>
  import("../views/OrderTicket").then(({ OrderTicket }) => ({ default: OrderTicket })),
);

export function Shell() {
  const [theme, toggleTheme, setTheme] = useTheme();
  const [collapsed, setCollapsed] = usePref("nav-collapsed", false);
  const [density] = useDensity();
  const zone = useTimezone();
  const effectiveReducedMotion = useEffectiveReducedMotion();
  const phone = usePhone();
  const standard = useExperience() === "standard";
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const reducedMotionRef = useRef(effectiveReducedMotion);
  reducedMotionRef.current = effectiveReducedMotion;

  useEffect(() => {
    document.body.classList.toggle("is-phone", phone);
  }, [phone]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll main region to top on route change
  useEffect(() => {
    if (typeof mainRef.current?.scrollTo === "function") {
      mainRef.current.scrollTo({
        top: 0,
        behavior: reducedMotionRef.current ? "auto" : "smooth",
      });
    }
  }, [pathname]);

  const [ticket, setTicket] = useState<boolean | null>(null);
  const [copilotOpen, setCopilotOpen] = useState<boolean | null>(null);
  const [evalOpen, setEvalOpen] = useState<boolean | null>(null);
  const [start, setStart] = useState<TicketStart>();
  const [inspectedSymbol, setInspectedSymbol] = useState<string | null | undefined>(undefined);
  const focused = useFocusedSymbol();
  useCommand("copilot", () => {
    if (!standard) setCopilotOpen(true);
  });
  useCommand("evaluate-decision", () => {
    if (!standard) setEvalOpen(true);
  });
  useEffect(() => {
    if (standard) {
      // Do not reopen an old advanced order or decision draft after a mode switch.
      setTicket(null);
      setCopilotOpen(null);
      setEvalOpen(null);
      setInspectedSymbol(undefined);
    }
  }, [standard]);
  const open = useCallback(
    (next?: TicketStart) => {
      if (standard) return;
      setStart(next ?? { symbol: focused });
      setTicket(true);
    },
    [focused, standard],
  );
  const openSymbol = useCallback(
    (symbol: string) => {
      if (standard) return;
      const clean = normalizeSymbol(symbol);
      if (clean) setInspectedSymbol(clean);
    },
    [standard],
  );
  return (
    <ThemeContext.Provider value={theme}>
      <ThemeActionContext.Provider value={setTheme}>
        <TicketContext.Provider value={open}>
          <SymbolDrawerContext.Provider value={openSymbol}>
            <div
              className={`shell${collapsed && !standard ? " shell-collapsed" : ""}`}
              data-experience={standard ? "standard" : "advanced"}
              data-timezone={zone}
              data-density={density}
              data-reduced-motion={effectiveReducedMotion ? "true" : undefined}
            >
              <a className="skip-link" href="#main-content">
                Skip to main content
              </a>
              <EnvTint />
              <Hotkeys key={String(standard)} standard={standard} />
              <Sidebar collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)} />
              <TopBar
                theme={theme}
                toggleTheme={toggleTheme}
                onOpenCopilot={() => setCopilotOpen(true)}
              />
              <main id="main-content" ref={mainRef} tabIndex={-1} className="shell-main">
                <CriticalStrip />
                <StaleBanner />
                {!standard && <WorkspaceTabs />}
                {phone && !standard && !allowedOnPhone(pathname) ? (
                  <Callout intent="primary" icon="mobile-phone" title="Desktop required">
                    <div className="stack-sm">
                      <p className="m-0">
                        This view modifies orders, strategies, or settings. Use a wider viewport to
                        place or edit changes; monitoring views and the kill switch remain available
                        here.
                      </p>
                      <div className="inline-actions">
                        <Button intent="primary" icon="dashboard" onClick={() => navigate("/")}>
                          Go to Overview
                        </Button>
                        <Button outlined icon="th-list" onClick={() => navigate("/positions")}>
                          View Positions
                        </Button>
                      </div>
                    </div>
                  </Callout>
                ) : (
                  <ErrorBoundary resetKey={pathname}>
                    <Outlet />
                  </ErrorBoundary>
                )}
              </main>
              <footer
                className="shell-foot"
                style={phone ? { gridColumn: 1, gridRow: 3, paddingBottom: 84 } : { minHeight: 28 }}
              >
                {!phone ? <span>Algotr Financial Intelligence</span> : null}
                <span>Long-only · Cash account</span>
                {!phone && !standard ? <span>Zone: {zone}</span> : null}
                {!phone && !standard ? (
                  <span>Ctrl+K Command palette · Esc×2 Kill switch</span>
                ) : null}
              </footer>
              <ErrorBoundary>
                <Suspense fallback={<ProgressBar className="route-progress" intent="primary" />}>
                  {!standard && inspectedSymbol !== undefined ? (
                    <SymbolDrawer
                      symbol={inspectedSymbol}
                      onClose={() => setInspectedSymbol(null)}
                    />
                  ) : null}
                  {!standard && copilotOpen !== null ? (
                    <CopilotDrawer isOpen={copilotOpen} onClose={() => setCopilotOpen(false)} />
                  ) : null}
                  {!standard && evalOpen !== null ? (
                    <EvaluateDecisionDialog
                      isOpen={evalOpen}
                      onClose={() => setEvalOpen(false)}
                      initialSymbol={focused}
                    />
                  ) : null}
                  {!standard && ticket !== null ? (
                    <OrderTicket isOpen={ticket} onClose={() => setTicket(false)} initial={start} />
                  ) : null}
                </Suspense>
              </ErrorBoundary>
            </div>
          </SymbolDrawerContext.Provider>
        </TicketContext.Provider>
      </ThemeActionContext.Provider>
    </ThemeContext.Provider>
  );
}
