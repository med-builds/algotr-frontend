import { ProgressBar } from "@blueprintjs/core";
import { lazy, type ReactNode, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { useExperience } from "./shell/experience";
import { Shell } from "./shell/Shell";

const Automation = lazy(() =>
  import("./views/Automation").then(({ Automation }) => ({ default: Automation })),
);
const Dashboard = lazy(() =>
  import("./views/Dashboard").then(({ Dashboard }) => ({ default: Dashboard })),
);

const CommandCenter = lazy(() =>
  import("./views/CommandCenter").then((found) => ({ default: found.CommandCenter })),
);
const Positions = lazy(() =>
  import("./views/Positions").then((found) => ({ default: found.Positions })),
);
const Orders = lazy(() => import("./views/Orders").then((found) => ({ default: found.Orders })));
const OrderBook = lazy(() =>
  import("./views/OrderBook").then((found) => ({ default: found.OrderBook })),
);
const Strategies = lazy(() =>
  import("./views/Strategies").then((found) => ({ default: found.Strategies })),
);
const StrategyDetail = lazy(() =>
  import("./views/Strategies").then((found) => ({ default: found.StrategyDetail })),
);
const Backtesting = lazy(() =>
  import("./views/Backtesting").then((found) => ({ default: found.Backtesting })),
);
const Risk = lazy(() => import("./views/Risk").then((found) => ({ default: found.Risk })));
const Compliance = lazy(() =>
  import("./views/Compliance").then((found) => ({ default: found.Compliance })),
);
const Reconciliation = lazy(() =>
  import("./views/Reconciliation").then((found) => ({ default: found.Reconciliation })),
);
const Blotter = lazy(() => import("./views/Blotter").then((found) => ({ default: found.Blotter })));
const Markets = lazy(() => import("./views/Markets").then((found) => ({ default: found.Markets })));
const Research = lazy(() =>
  import("./views/Research").then((found) => ({ default: found.Research })),
);
const Settings = lazy(() =>
  import("./views/Settings").then((found) => ({ default: found.Settings })),
);
const Audit = lazy(() => import("./views/Audit").then((found) => ({ default: found.Audit })));
const System = lazy(() => import("./views/System").then((found) => ({ default: found.System })));
const Signals = lazy(() => import("./views/Signals").then((found) => ({ default: found.Signals })));

const StandardHome = lazy(() => import("./views/standard/Home"));
const StandardPortfolio = lazy(() => import("./views/standard/Portfolio"));
const StandardAutopilot = lazy(() => import("./views/standard/Autopilot"));
const StandardActivity = lazy(() => import("./views/standard/Activity"));
const StandardProtection = lazy(() => import("./views/standard/Protection"));
const StandardSettings = lazy(() => import("./views/standard/Settings"));
const Setup = lazy(() => import("./views/standard/Setup"));

function ExperienceRoute({ standard, advanced }: { standard: ReactNode; advanced: ReactNode }) {
  return useExperience() === "standard" ? standard : advanced;
}

export function App() {
  return (
    <ErrorBoundary title="The terminal hit an unexpected error">
      <BrowserRouter basename="/ui/">
        <Suspense fallback={<ProgressBar className="route-progress" intent="primary" />}>
          <Routes>
            <Route element={<Shell />}>
              <Route
                index
                element={<ExperienceRoute standard={<StandardHome />} advanced={<Dashboard />} />}
              />
              <Route
                path="dashboard"
                element={<ExperienceRoute standard={<StandardHome />} advanced={<Dashboard />} />}
              />
              <Route
                path="command-center"
                element={
                  <ExperienceRoute standard={<StandardActivity />} advanced={<CommandCenter />} />
                }
              />
              <Route
                path="activity"
                element={
                  <ExperienceRoute standard={<StandardActivity />} advanced={<CommandCenter />} />
                }
              />
              <Route path="reconciliation" element={<Reconciliation />} />
              <Route path="markets" element={<Markets />} />
              <Route
                path="positions"
                element={
                  <ExperienceRoute standard={<StandardPortfolio />} advanced={<Positions />} />
                }
              />
              <Route path="orders" element={<Orders />} />
              <Route path="blotter" element={<Blotter />} />
              <Route path="book" element={<OrderBook />} />
              <Route path="strategies" element={<Strategies />} />
              <Route path="strategies/:name" element={<StrategyDetail />} />
              <Route path="signals" element={<Signals />} />
              <Route path="research" element={<Research />} />
              <Route path="backtesting" element={<Backtesting />} />
              <Route
                path="risk"
                element={<ExperienceRoute standard={<StandardProtection />} advanced={<Risk />} />}
              />
              <Route path="compliance" element={<Compliance />} />
              <Route path="audit" element={<Audit />} />
              <Route
                path="automation"
                element={
                  <ExperienceRoute standard={<StandardAutopilot />} advanced={<Automation />} />
                }
              />
              <Route path="system" element={<System />} />
              <Route path="setup" element={<Setup />} />
              <Route
                path="settings"
                element={
                  <ExperienceRoute standard={<StandardSettings />} advanced={<Settings />} />
                }
              />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
