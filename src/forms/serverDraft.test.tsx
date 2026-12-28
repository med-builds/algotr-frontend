import { act, renderHook } from "@testing-library/react";
import { useServerDraft } from "./serverDraft";

describe("server-backed settings drafts", () => {
  const initial = { mode: "off", allocation: 0.3 };
  it("keeps edits across unrelated polling responses", () => {
    const { result, rerender } = renderHook(({ server }) => useServerDraft(server), {
      initialProps: { server: initial },
    });
    act(() => result.current.setDraft({ ...initial, allocation: 0.4 }));
    rerender({ server: { ...initial } });
    expect(result.current.draft?.allocation).toBe(0.4);
    expect(result.current.dirty).toBe(true);
    expect(result.current.conflict).toBe(false);
  });
  it("detects concurrent changes while retaining unsaved edits until discarded", () => {
    const { result, rerender } = renderHook(({ server }) => useServerDraft(server), {
      initialProps: { server: initial },
    });
    act(() => result.current.setDraft({ ...initial, allocation: 0.4 }));
    rerender({ server: { ...initial, mode: "dry-run" } });
    expect(result.current.conflict).toBe(true);
    expect(result.current.draft).toEqual({ mode: "off", allocation: 0.4 });
    act(() => result.current.discard());
    expect(result.current.conflict).toBe(false);
    expect(result.current.dirty).toBe(false);
    expect(result.current.draft).toEqual({ mode: "dry-run", allocation: 0.3 });
  });
  it("does not resurrect completed edits after a subsequent refresh", () => {
    const { result, rerender } = renderHook(({ server }) => useServerDraft(server), {
      initialProps: { server: initial },
    });
    const saved = { ...initial, allocation: 0.4 };
    act(() => result.current.setDraft(saved));
    rerender({ server: saved });
    expect(result.current.dirty).toBe(false);
    rerender({ server: { ...saved, mode: "paper" } });
    expect(result.current.draft?.mode).toBe("paper");
    expect(result.current.conflict).toBe(false);
  });
});
