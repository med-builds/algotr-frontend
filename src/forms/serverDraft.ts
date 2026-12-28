import { useEffect, useState } from "react";

interface Edit<T> {
  base: T;
  value: T;
}

// The API returns JSON objects; compare values rather than query response identity.
function same<T>(left: T | undefined, right: T | undefined): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Do not overwrite in-progress edits when a polling query refreshes.
 * If server settings changed since editing began, require a deliberate discard/review.
 * This is a client guard, not a substitute for server-side compare-and-swap.
 */
export function useServerDraft<T>(server: T | undefined) {
  const [edit, setEdit] = useState<Edit<T>>();
  useEffect(() => {
    if (edit && same(edit.value, server)) setEdit(undefined);
  }, [edit, server]);
  const dirty = Boolean(edit && !same(edit.value, server));
  const conflict = Boolean(dirty && edit && !same(edit.base, server));
  const draft = dirty ? edit?.value : server;
  return {
    draft,
    dirty,
    conflict,
    setDraft: (value: T) => {
      if (!server) return;
      setEdit(
        same(value, server) ? undefined : { base: dirty && edit ? edit.base : server, value },
      );
    },
    discard: () => setEdit(undefined),
  };
}
