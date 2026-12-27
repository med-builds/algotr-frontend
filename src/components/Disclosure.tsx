import { Button } from "@blueprintjs/core";
import { type ReactNode, useId, useState } from "react";

export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  const id = useId();
  return (
    <section className="panel stack-sm">
      <Button
        minimal
        fill
        alignText="left"
        rightIcon={open ? "chevron-up" : "chevron-down"}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setVisited(true);
          setOpen((value) => !value);
        }}
      >
        {title}
      </Button>
      <div id={id} hidden={!open} className={open ? "stack" : undefined}>
        {visited ? children : null}
      </div>
    </section>
  );
}
