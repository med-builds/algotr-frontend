import { AutomationEditor } from "./editors";
import { LinkAction, Page, Panel } from "./shared";

export default function Autopilot() {
  return (
    <Page
      title="Autopilot"
      description="Control how ALGOTr evaluates opportunities and sends practice orders."
    >
      <AutomationEditor />
      <Panel title="Learn and review">
        <LinkAction to="/command-center">See decisions and orders</LinkAction>
        <LinkAction to="/risk">Review safety checks</LinkAction>
        <details className="consumer-details">
          <summary>How decisions are made</summary>
          <p>
            ALGOTr evaluates approved strategies and available evidence. It may choose not to trade
            when data, Shariah screening or safety checks are insufficient. Practice results are not
            predictions of real-money returns.
          </p>
          <LinkAction to="/research">Research and models in Advanced</LinkAction>
        </details>
      </Panel>
    </Page>
  );
}
