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
  it("pins the reviewed revision until the edit is discarded", () => {
    const { result, rerender } = renderHook(
      ({ server, revision }) => useServerDraft(server, revision),
      { initialProps: { server: initial, revision: '"first"' } },
    );
    act(() => result.current.setDraft({ ...initial, allocation: 0.4 }));
    rerender({ server: { ...initial }, revision: '"second"' });
    expect(result.current.conflict).toBe(true);
    expect(result.current.revision).toBe('"first"');
    act(() => result.current.setDraft({ ...initial, allocation: 0.5 }));
    expect(result.current.revision).toBe('"first"');
    act(() => result.current.discard());
    expect(result.current.revision).toBe('"second"');
    expect(result.current.dirty).toBe(false);
  });
  it("clears a completed edit when a refresh temporarily has no revision", () => {
    const { result, rerender } = renderHook(
      ({ server, revision }: { server: typeof initial; revision?: string }) =>
        useServerDraft(server, revision),
      { initialProps: { server: initial, revision: '"first"' as string | undefined } },
    );
    const saved = { ...initial, allocation: 0.4 };
    act(() => result.current.setDraft(saved));
    rerender({ server: saved, revision: undefined });
    rerender({ server: { ...saved, mode: "paper" }, revision: '"second"' });
    expect(result.current.draft?.mode).toBe("paper");
    expect(result.current.dirty).toBe(false);
  });
});
